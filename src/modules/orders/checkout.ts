"use server";

import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getProductBySlug } from "@/modules/catalog/repo";
import { createCheckoutSession } from "@/modules/payments/gateway";
import type { PriceBreakdown } from "@/modules/pricing/engine";

export async function startCheckout(orderId: string): Promise<{ error?: string }> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return { error: "Payments are not configured in this environment." };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const { createClient } = await import("@supabase/supabase-js");
  const supabaseService = createClient(url, key);

  const { data: order } = await supabaseService
    .from("orders")
    .select("id, status, total_cents")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  if (order.status !== "awaiting_payment") {
    return { error: "This order does not need a payment." };
  }

  const { data: item } = await supabase
    .from("order_items")
    .select("product_id, quantity, price_breakdown, specs")
    .eq("order_id", orderId)
    .limit(1)
    .maybeSingle();
  if (!item) return { error: "Order item not found." };

  const product = await getProductBySlug(item.product_id);
  if (!product) return { error: "Product not found." };

  let checkoutUrl: string | null = null;
  try {
    checkoutUrl = await createCheckoutSession({
      orderId,
      product,
      price: item.price_breakdown as PriceBreakdown,
      currency: "EUR",
      specs: (item.specs as Record<string, unknown>) ?? {},
      successUrl: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/account/orders/${orderId}?checkout=success`,
      cancelUrl: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/account/orders/${orderId}?checkout=canceled`,
    });
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Could not start checkout.",
    };
  }

  if (!checkoutUrl) {
    return { error: "Stripe is not configured; payment is unavailable." };
  }

  redirect(checkoutUrl);
}
