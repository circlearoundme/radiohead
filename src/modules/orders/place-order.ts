"use server";

import { z } from "zod";
import { randomUUID } from "crypto";
import { getProductBySlug } from "@/modules/catalog/repo";
import { quoteProduct } from "@/modules/pricing/quote";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { checkVies, formatValidVatId } from "@/modules/orders/vat";
import { rateLimitAction } from "@/lib/rate-limit";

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
    quote = quoteProduct(product, {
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

  // Shop settings: orders below the minimum are priced up to it (the floor
  // also shows live in the configurator, so the price is no surprise).
  const { getSettings, applyMinOrder } = await import("@/modules/settings/repo");
  const { minOrderCents } = await getSettings();
  if (quote.totalCents < minOrderCents) {
    quote.totalCents = applyMinOrder(minOrderCents, quote.totalCents);
  }

  const specs = {
    size: sizeLabel,
    options: parsed.data.options,
    turnaround: parsed.data.turnaround,
    delivery: parsed.data.delivery ?? "pickup",
    ...(parsed.data.vatId ? { vatId: parsed.data.vatId } : {}),
  };

  let orderId: string;

  if (isSupabaseConfigured()) {
    const { getSupabaseServerClient } = await import("@/lib/supabase/server");
    const userClient = await getSupabaseServerClient();
    const {
      data: { user },
    } = userClient
      ? await userClient.auth.getUser()
      : { data: { user: null } };

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    if (!key) return { error: "Database is not configured." };
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, key);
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
    const {
      data: { user: buyer },
    } = userClient ? await userClient.auth.getUser() : { data: { user: null } };
    await sendShopNotification({
      orderId,
      productName: product.name,
      quantity: parsed.data.qty,
      totalFormatted: formatPrice(quote.totalCents),
      buyerEmail: buyer?.email ?? null,
    });
  } else {
    orderId = parsed.data.clientOrderId ?? randomUUID();
  }

  const { getSupabaseServerClient } = await import("@/lib/supabase/server");
  const userClient = await getSupabaseServerClient();
  const {
    data: { user },
  } = userClient ? await userClient.auth.getUser() : { data: { user: null } };

  if (user) {
    return { redirectTo: `/account/orders/${orderId}` };
  }

  // Guests land on the public tracking page, which only shows the order with
  // the per-order access token -- without it the page reads as unauthorized
  // right after placing.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let token = "";
  if (url && key) {
    const { createClient } = await import("@supabase/supabase-js");
    const service = createClient(url, key);
    const { data: row } = await service
      .from("orders")
      .select("access_token")
      .eq("id", orderId)
      .maybeSingle();
    token = row?.access_token ?? "";
  }
  // The client navigates itself: a redirect() thrown inside a server action
  // surfaces as a NEXT_REDIRECT error when awaited in a client try/catch.
  return { redirectTo: `/orders/${orderId}${token ? `?t=${token}` : ""}` };
}
