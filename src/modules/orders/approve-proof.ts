"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseServiceClient } from "@/lib/supabase/service";
import { secretMatches } from "@/lib/secret-compare";
import { resolveOrderToken, setOrderTokenCookie } from "./order-token";
import { approveAndCapture } from "./approve";

// Proof approval authorizes the payment capture, so the caller must be the
// order's buyer or hold the per-order access token from the guest tracking
// link -- knowing the order UUID alone must never be enough.
export async function approveProof(
  orderId: string,
  token?: string,
): Promise<{ error?: string }> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return { error: "Accounts are not configured in this environment." };
  }

  const supabaseService = await supabaseServiceClient();
  if (!supabaseService) {
    return { error: "Accounts are not configured in this environment." };
  }

  const { data: order } = await supabaseService
    .from("orders")
    .select("id, status, buyer_id, access_token")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  if (order.status !== "proof_sent") {
    return { error: "This order has no proof waiting for approval." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const guestToken = await resolveOrderToken(orderId, token);
  const authorized =
    (guestToken && secretMatches(guestToken, order.access_token)) ||
    (user && order.buyer_id && user.id === order.buyer_id);
  if (!authorized) return { error: "Order not found." };

  // Same as startCheckout: an email-link token becomes the cookie, so the rest
  // of the visit never needs it in a URL.
  if (guestToken && secretMatches(guestToken, order.access_token)) {
    await setOrderTokenCookie(orderId, guestToken);
  }

  const result = await approveAndCapture(orderId);
  if (result.error) return result;

  revalidatePath(`/account/orders/${orderId}`);
  return {};
}
