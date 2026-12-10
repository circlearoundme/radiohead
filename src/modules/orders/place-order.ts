"use server";

import { z } from "zod";
import { randomUUID } from "crypto";
import { getProductBySlug } from "@/modules/catalog/repo";
import { quoteForOrder } from "@/modules/pricing/quote-order";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { checkVies, formatValidVatId } from "@/modules/orders/vat";
import { rateLimitAction } from "@/lib/rate-limit";
import { supabaseServiceClient as serviceClient } from "@/lib/supabase/service";
import { setOrderTokenCookie } from "./order-token";

const placeOrderSchema = z.object({
  product_id: z.string().min(1).max(100),
  qty: z.number().int().min(1).max(100000),
  options: z.record(z.string().min(1).max(100), z.string().min(1).max(100)),
  customSize: z
    .object({
      widthMm: z.number().min(1).max(10000),
      heightMm: z.number().min(1).max(10000),
    })
    .nullable()
    .optional(),
  turnaround: z.enum(["standard", "express"]),
  delivery: z.enum(["pickup", "courier"]).optional(),
  vatId: z.string().min(3).max(20).optional(),
  size: z.string().min(1).max(100).optional(),
  clientOrderId: z.string().uuid().optional(),
  fileIds: z.array(z.string().uuid()).max(10),
  termsAccepted: z.literal(true),
});

export async function placeOrder(
  input: unknown,
): Promise<{ error?: string; redirectTo?: string }> {
  // Each placement can trigger an outbound VIES lookup and a shop
  // notification email, so unauthenticated abuse is cheap and loud.
  const limited = await rateLimitAction("place-order", 10, 60_000);
  if (!limited.allowed) {
    return { error: "Too many orders from this connection. Try again in a minute." };
  }

  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Invalid order." };
  }

  const product = await getProductBySlug(parsed.data.product_id);
  if (!product) return { error: "Unknown product." };

  if (parsed.data.vatId) {
    if (!formatValidVatId(parsed.data.vatId)) {
      return { error: "This VAT ID is not well-formed." };
    }
    const vies = await checkVies(parsed.data.vatId);
    if ("reason" in vies) {
      return { error: vies.reason };
    }
  }

  let quote;
  try {
    quote = await quoteForOrder(product, {
      quantity: parsed.data.qty,
      size: parsed.data.size,
      options: parsed.data.options,
      customSize: parsed.data.customSize ?? null,
      turnaround: parsed.data.turnaround,
      delivery: parsed.data.delivery,
    });
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Could not price this order.",
    };
  }

  // M7: derive the size label server-side from the catalog instead of trusting
  // the client's free text.
  const sizeLabel = parsed.data.size
    ? product.sizes.find((s) => s.value === parsed.data.size)?.label ??
      parsed.data.size
    : parsed.data.customSize
      ? `Custom ${parsed.data.customSize.widthMm} × ${parsed.data.customSize.heightMm} mm`
      : "Custom";

  const specs = {
    size: sizeLabel,
    options: parsed.data.options,
    turnaround: parsed.data.turnaround,
    delivery: parsed.data.delivery ?? "pickup",
    ...(parsed.data.vatId ? { vatId: parsed.data.vatId } : {}),
  };

  let orderId: string;

  // One session read for the whole action: it used to call getUser() up to three
  // times (placing, notifying, redirecting), which is three auth round-trips on
  // the slowest path in the shop.
  const { getSupabaseServerClient } = await import("@/lib/supabase/server");
  const userClient = await getSupabaseServerClient();
  const {
    data: { user },
  } = userClient ? await userClient.auth.getUser() : { data: { user: null } };

  if (isSupabaseConfigured()) {
    const supabase = await serviceClient();
    if (!supabase) return { error: "Database is not configured." };
    const { data, error } = await supabase.rpc("place_order", {
      p_product_id: product.slug,
      p_specs: specs,
      p_quantity: parsed.data.qty,
      p_unit_price_cents: quote.unitPriceCents,
      p_total_cents: quote.totalCents,
      p_price_breakdown: quote,
      p_file_ids: parsed.data.fileIds,
      p_buyer: user?.id ?? null,
    });
    if (error || !data) {
      console.error("place_order failed", error);
      return { error: "Could not place the order. Please try again." };
    }
    orderId = data as string;

    // Internal heads-up: let the shop know an order landed. Never blocks
    // placement (sendTransactionalEmail swallows its own failures).
    const { sendShopNotification } = await import("@/modules/emails/send");
    const { formatPrice } = await import("@/i18n/format");
    await sendShopNotification({
      orderId,
      productName: product.name,
      quantity: parsed.data.qty,
      totalFormatted: formatPrice(quote.totalCents),
      buyerEmail: user?.email ?? null,
    });
  } else {
    orderId = parsed.data.clientOrderId ?? randomUUID();
  }

  if (user) {
    return { redirectTo: `/account/orders/${orderId}` };
  }

  // Guests land on the public tracking page. The token goes into an httpOnly
  // cookie the page can read, not into the URL: a query string is copied into
  // history, referrers and analytics, and that token approves the proof.
  let token = "";
  const service = await serviceClient();
  if (service) {
    const { data: row } = await service
      .from("orders")
      .select("access_token")
      .eq("id", orderId)
      .maybeSingle();
    token = row?.access_token ?? "";
  }
  if (token) await setOrderTokenCookie(orderId, token);
  // The client navigates itself: a redirect() thrown inside a server action
  // surfaces as a NEXT_REDIRECT error when awaited in a client try/catch.
  return { redirectTo: `/orders/${orderId}` };
}
