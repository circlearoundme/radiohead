"use server";

import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getProductBySlug } from "@/modules/catalog/repo";
import { createCheckoutSession } from "@/modules/payments/gateway";
import { siteUrl } from "@/lib/site-url";
import { secretMatches } from "@/lib/secret-compare";
import type { PriceBreakdown } from "@/modules/pricing/engine";

export async function startCheckout(
  orderId: string,
  token?: string,
): Promise<{ error?: string; redirectTo?: string }> {
  const supabase = await getSupabaseServerClient();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!supabase || !url || !key) {
    return { error: "Payments are not configured in this environment." };
  }

  const { createClient } = await import("@supabase/supabase-js");
  const supabaseService = createClient(url, key);

  const { data: order } = await supabaseService
    .from("orders")
    .select("id, status, total_cents, buyer_id, access_token")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  if (order.status !== "awaiting_payment") {
    return { error: "This order does not need a payment." };
  }

  // Explicit authorization: the signed-in buyer, or the per-order access
  // token from the guest tracking link. The service client below bypasses
  // RLS, so this check is the gate.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const authorized =
    (token && secretMatches(token, order.access_token)) ||
    (user && order.buyer_id && user.id === order.buyer_id);
  if (!authorized) return { error: "Order not found." };

  // An invoice already exists for this order: card checkout would double-bill.
  const { data: payment } = await supabaseService
    .from("payments")
    .select("id")
    .eq("order_id", orderId)
    .maybeSingle();
  if (payment) {
    return { error: "This order is invoiced and pays by invoice." };
  }

  // Service client: the caller was authorized above, and the user-scoped
  // client cannot read guest orders' items (RLS has no anon policy), which
  // used to fail guest payment with "Order item not found".
  const { data: item } = await supabaseService
    .from("order_items")
    .select("quantity, price_breakdown, specs, products(slug)")
    .eq("order_id", orderId)
    .limit(1)
    .maybeSingle();
  if (!item) return { error: "Order item not found." };

  const product = await getProductBySlug(
    (item.products as unknown as { slug: string } | null)?.slug ?? "",
  );
  if (!product) return { error: "Product not found." };

  let checkoutUrl: string | null = null;
  try {
    checkoutUrl = await createCheckoutSession({
      orderId,
      product,
      price: item.price_breakdown as PriceBreakdown,
      currency: "EUR",
      specs: (item.specs as Record<string, unknown>) ?? {},
      // H4: guests have no account; send them to the public order page.
      // Both buyers and guests land on the payment-success page: it confirms
      // the email that follows and offers tracking, account creation or sign-in.
      successUrl: order.buyer_id
        ? `${siteUrl()}/payment/success?order=${orderId}`
        : `${siteUrl()}/payment/success?order=${orderId}&t=${order.access_token}`,
      cancelUrl: order.buyer_id
        ? `${siteUrl()}/account/orders/${orderId}?checkout=canceled`
        : `${siteUrl()}/orders/${orderId}?checkout=canceled&t=${order.access_token}`,
    });
  } catch (e) {
    console.error("createCheckoutSession failed", e);
    return { error: "Could not start checkout. Please try again." };
  }

  // Return the target instead of calling redirect(): a redirect thrown inside
  // a server action surfaces as a NEXT_REDIRECT error when the client's
  // await sits in a try/catch. The client navigates itself.
  if (!checkoutUrl) {
    return { error: "Stripe is not configured; payment is unavailable." };
  }

  return { redirectTo: checkoutUrl };
}
