import { captureAmountCents } from "./capture";
import { capturePaymentIntent } from "@/modules/payments/gateway";
import { supabaseServiceClient } from "@/lib/supabase/service";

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
const MIN_AGE_MS = 15 * 60 * 1000;
const BATCH = 50;

type OrderRow = { id: string; total_cents: number };

export async function reconcileUncapturedApprovals(): Promise<{
  captured: number;
  alreadyCaptured: number;
  needsAttention: number;
  error?: string;
}> {
  const supabase = await supabaseServiceClient();
  if (!supabase) {
    return { captured: 0, alreadyCaptured: 0, needsAttention: 0, error: "Database is not configured." };
  }

  const cutoff = new Date(Date.now() - MIN_AGE_MS).toISOString();
  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, total_cents")
    .eq("status", "proof_approved")
    .eq("payment_status", "authorized")
    .lt("created_at", cutoff)
    .limit(BATCH);
  if (error) {
    return { captured: 0, alreadyCaptured: 0, needsAttention: 0, error: error.message };
  }

  let captured = 0;
  let alreadyCaptured = 0;
  let needsAttention = 0;

  for (const order of (orders ?? []) as OrderRow[]) {
    const { data: payment } = await supabase
      .from("payments")
      .select("provider, provider_ref, amount_cents, status")
      .eq("order_id", order.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{
        provider: string;
        provider_ref: string;
        amount_cents: number;
        status: string;
      }>();

    // Invoice-backed and already-settled orders are not this pass's business.
    if (!payment || payment.provider === "stripe_invoice") continue;
    if (payment.status !== "authorized") continue;

    const amount = captureAmountCents(order.total_cents, payment.amount_cents) ?? undefined;
    const result = await capturePaymentIntent(payment.provider_ref, amount);

    if (!result.ok) {
      // "already captured" is a success seen from here: the money is in, only
      // our record is behind. Anything else is a job that may print unpaid.
      if (/already been captured/i.test(result.error ?? "")) {
        await markPaid(order.id, payment.provider_ref, "Recovered: Stripe had already captured this payment.");
        alreadyCaptured += 1;
      } else {
        needsAttention += 1;
        await supabase.from("order_events").insert({
          order_id: order.id,
          status: "proof_approved",
          note: `Capture still failing: ${result.error ?? "unknown error"}. The authorization expires; collect payment another way.`,
        });
      }
      continue;
    }

    await markPaid(order.id, payment.provider_ref, "Capture completed by the reconciliation pass.");
    captured += 1;
  }

  return { captured, alreadyCaptured, needsAttention };
}

async function markPaid(orderId: string, providerRef: string, note: string): Promise<void> {
  const supabase = await supabaseServiceClient();
  if (!supabase) return;
  await supabase.from("payments").update({ status: "paid" }).eq("provider_ref", providerRef);
  await supabase.from("orders").update({ payment_status: "paid" }).eq("id", orderId);
  await supabase.from("order_events").insert({
    order_id: orderId,
    status: "proof_approved",
    note,
  });
}
