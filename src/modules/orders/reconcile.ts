import { captureAmountCents } from "./capture";
import { capturePaymentIntent } from "@/modules/payments/gateway";
import { supabaseServiceClient } from "@/lib/supabase/service";
import { createWriteTracker } from "@/lib/db-write";

// `approveAndCapture` flips the order to `proof_approved` before it asks Stripe
// for the money. That ordering is deliberate (only one caller may capture), but
// it has a hole: if the process dies, the function times out, or Stripe answers
// 5xx between the two, the order is approved, `payments.status` is still
// `authorized`, and nothing in the app ever looks at it again. The
// authorization expires after seven days and the job prints unpaid.
//
// This pass is the repair: every approved order with an uncaptured
// authorization gets captured, and a payment that Stripe says is already
// captured is recorded as such instead of being retried forever.
const BATCH = 50;

// Orders that something touched in the last quarter of an hour are left alone,
// so a pass never races an `approveAndCapture` that is still in flight. This
// reads `order_events`, not `orders.created_at`: orders has no approval
// timestamp, and a long-lived order is older than this window the moment it is
// approved, which made the guard measure nothing. The row this pass writes when
// a capture fails doubles as the backoff, so a failing order is retried on the
// next run rather than every time.
const RECENT_MS = 15 * 60 * 1000;

type OrderRow = { id: string; total_cents: number };

type PaymentRow = {
  provider: string;
  provider_ref: string;
  amount_cents: number;
  status: string;
};

export async function reconcileUncapturedApprovals(): Promise<{
  captured: number;
  alreadyCaptured: number;
  needsAttention: number;
  skipped: number;
  error?: string;
}> {
  const empty = { captured: 0, alreadyCaptured: 0, needsAttention: 0, skipped: 0 };
  const supabase = await supabaseServiceClient();
  if (!supabase) return { ...empty, error: "Database is not configured." };

  const { data: recent, error: recentError } = await supabase
    .from("order_events")
    .select("order_id")
    .gt("created_at", new Date(Date.now() - RECENT_MS).toISOString());
  if (recentError) return { ...empty, error: recentError.message };
  const busy = new Set((recent ?? []).map((row) => (row as { order_id: string }).order_id));

  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, total_cents")
    .eq("status", "proof_approved")
    .eq("payment_status", "authorized")
    .limit(BATCH);
  if (error) return { ...empty, error: error.message };

  let captured = 0;
  let alreadyCaptured = 0;
  let needsAttention = 0;
  let skipped = 0;

  for (const order of (orders ?? []) as OrderRow[]) {
    if (busy.has(order.id)) {
      skipped += 1;
      continue;
    }

    const { data: payment } = await supabase
      .from("payments")
      .select("provider, provider_ref, amount_cents, status")
      .eq("order_id", order.id)
      .maybeSingle<PaymentRow>();

    // Invoice-backed and already-settled orders are not this pass's business.
    if (!payment || payment.provider === "stripe_invoice") continue;
    if (payment.status !== "authorized") continue;

    const amount = captureAmountCents(order.total_cents, payment.amount_cents) ?? undefined;
    const result = await capturePaymentIntent(payment.provider_ref, amount);

    if (!result.ok) {
      // "already captured" is a success seen from here: the money is in, only
      // our record is behind. Anything else is a job that may print unpaid.
      if (/already been captured/i.test(result.error ?? "")) {
        const recorded = await markPaid(
          order.id,
          payment.provider_ref,
          "Recovered: Stripe had already captured this payment.",
        );
        if (recorded) alreadyCaptured += 1;
        else needsAttention += 1;
      } else {
        needsAttention += 1;
        await note(
          order.id,
          `Capture still failing: ${result.error ?? "unknown error"}. The authorization expires; collect payment another way.`,
        );
      }
      continue;
    }

    const recorded = await markPaid(
      order.id,
      payment.provider_ref,
      "Capture completed by the reconciliation pass.",
    );
    if (recorded) captured += 1;
    else needsAttention += 1;
  }

  return { captured, alreadyCaptured, needsAttention, skipped };
}

// These three writes are the record that money moved: a silent failure here is
// worse than a failed capture, because the charge already exists at Stripe. The
// caller counts the order as needing attention when any of them does not land.
async function markPaid(
  orderId: string,
  providerRef: string,
  note: string,
): Promise<boolean> {
  const supabase = await supabaseServiceClient();
  if (!supabase) return false;
  const db = createWriteTracker((label, error) =>
    console.error(`reconcile (${orderId}): ${label} failed`, error),
  );
  await db.write(
    "payments.paid",
    supabase.from("payments").update({ status: "paid" }).eq("provider_ref", providerRef),
  );
  await db.write(
    "orders.paid",
    supabase.from("orders").update({ payment_status: "paid" }).eq("id", orderId),
  );
  await db.write(
    "order_events.capture",
    supabase.from("order_events").insert({
      order_id: orderId,
      status: "proof_approved",
      note,
    }),
  );
  return !db.failed;
}

async function note(orderId: string, text: string): Promise<void> {
  const supabase = await supabaseServiceClient();
  if (!supabase) return;
  const { error } = await supabase.from("order_events").insert({
    order_id: orderId,
    status: "proof_approved",
    note: text,
  });
  if (error) console.error(`reconcile (${orderId}): order_events insert failed`, error);
}
