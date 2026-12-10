import { cancelPaymentIntent } from "@/modules/payments/gateway";
import { supabaseServiceClient } from "@/lib/supabase/service";
import { createWriteTracker } from "@/lib/db-write";

type ReleaseOutcome =
  | { released: true; reason: "released" }
  | {
      released: false;
      reason: "no-payment" | "not-authorized" | "db" | "invoice" | "needs-manual-refund";
      detail?: string;
    };

type PaymentRow = {
  provider: string;
  provider_ref: string;
  status: string;
  amount_cents: number;
};

const money = (cents: number) => `${(cents / 100).toFixed(2)} EUR`;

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
    .maybeSingle<PaymentRow>();

  if (!payment) return { released: false, reason: "no-payment" };
  if (payment.provider === "stripe_invoice") {
    return { released: false, reason: "invoice" };
  }
  // Nothing was ever authorized, so there is no hold to release, and telling the
  // desk to refund money that was never taken would be wrong.
  if (payment.status === "pending" || payment.status === "failed") {
    return { released: false, reason: "not-authorized" };
  }
  if (payment.status === "disputed") {
    return {
      released: false,
      reason: "needs-manual-refund",
      detail: `A dispute is open on this payment (${money(payment.amount_cents)}). Answer it in Stripe; the order is canceled either way.`,
    };
  }
  if (payment.status === "paid" || payment.status === "partially_refunded") {
    return {
      released: false,
      reason: "needs-manual-refund",
      detail: `The card was already charged ${money(payment.amount_cents)}. Refund it in Stripe; the order is canceled either way.`,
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

  // The hold is gone at Stripe whatever happens below, so a failed write is
  // reported rather than retried: it leaves the local record saying "authorized"
  // for a payment that no longer is.
  const db = createWriteTracker((label, error) =>
    console.error(`release (${orderId}): ${label} failed`, error),
  );
  await db.write(
    "payments.released",
    supabase.from("payments").update({ status: "failed" }).eq("order_id", orderId),
  );
  await db.write(
    "orders.payment_status",
    supabase
      .from("orders")
      .update({ payment_status: "failed" })
      .eq("id", orderId)
      .eq("payment_status", "authorized"),
  );
  await db.write(
    "order_events.released",
    supabase.from("order_events").insert({
      order_id: orderId,
      status: "canceled",
      actor,
      note: "Authorization released on cancellation; nothing was captured.",
    }),
  );
  if (db.failed) {
    return {
      released: false,
      reason: "db",
      detail: `The authorization was released at Stripe, but this order's payment status could not be updated (${db.failures.join(", ")}). Fix it by hand.`,
    };
  }

  return { released: true, reason: "released" };
}
