import { cancelPaymentIntent } from "@/modules/payments/gateway";
import { supabaseServiceClient } from "@/lib/supabase/service";

type ReleaseOutcome =
  | { released: true; reason: "released" }
  | {
      released: false;
      reason: "no-payment" | "db" | "invoice" | "needs-manual-refund";
      detail?: string;
    };

// Cancelling an order used to be a status write and nothing else: the card hold
// stayed in place until Stripe expired it (or was captured by a later mistake),
// and `deleteOrder` then removed the payment row along with the order, so
// nothing recorded that money had ever been authorized.
//
// Releasing an uncaptured authorization is safe to do automatically because no
// money moves. A payment that was already captured is not: refunding is a human
// decision, so the caller is told to make it.
export async function releasePaymentOnCancel(
  orderId: string,
  actor: string | null,
): Promise<ReleaseOutcome> {
  const supabase = await supabaseServiceClient();
  if (!supabase) return { released: false, reason: "db" };

  const { data: payment } = await supabase
    .from("payments")
    .select("provider, provider_ref, status, amount_cents")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{
      provider: string;
      provider_ref: string;
      status: string;
      amount_cents: number;
    }>();

  if (!payment) return { released: false, reason: "no-payment" };
  if (payment.provider === "stripe_invoice") {
    return { released: false, reason: "invoice" };
  }
  if (payment.status === "paid" || payment.status === "partially_refunded") {
    return {
      released: false,
      reason: "needs-manual-refund",
      detail: `The card was already charged ${(payment.amount_cents / 100).toFixed(2)} EUR. Refund it in Stripe; the order is canceled either way.`,
    };
  }

  const result = await cancelPaymentIntent(payment.provider_ref);
  if (!result.ok) {
    return {
      released: false,
      reason: "needs-manual-refund",
      detail: result.alreadySettled
        ? `Stripe says this payment was already captured. Refund it in Stripe if the job will not run.`
        : (result.error ?? "The authorization could not be released."),
    };
  }

  await supabase.from("payments").update({ status: "failed" }).eq("order_id", orderId);
  await supabase
    .from("orders")
    .update({ payment_status: "failed" })
    .eq("id", orderId)
    .eq("payment_status", "authorized");
  await supabase.from("order_events").insert({
    order_id: orderId,
    status: "canceled",
    actor,
    note: "Authorization released on cancellation; nothing was captured.",
  });

  return { released: true, reason: "released" };
}
