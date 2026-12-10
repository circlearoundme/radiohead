import { captureAmountCents } from "./capture";
import { capturePaymentIntent } from "@/modules/payments/gateway";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { ConfirmationEmail } from "@/modules/emails/templates/proof-email";
import { supabaseServiceClient as serviceClient } from "@/lib/supabase/service";
import { createWriteTracker } from "@/lib/db-write";

async function orderProductName(supabase: NonNullable<Awaited<ReturnType<typeof serviceClient>>>, orderId: string): Promise<string> {
  const { data } = await supabase
    .from("order_items")
    .select("products(name)")
    .eq("order_id", orderId)
    .limit(1)
    .maybeSingle();
  return (
    (data?.products as unknown as { name: string } | null)?.name ?? "your order"
  );
}

type OrderRow = {
  id: string;
  status: string;
  total_cents: number;
};

type PaymentRow = {
  provider_ref: string;
  provider: string;
  amount_cents: number;
};

export async function approveAndCapture(
  orderId: string,
  options: { actor?: string | null; manualByStaff?: boolean } = {},
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await serviceClient();
  if (!supabase) {
    return {
      ok: false,
      error: "The database is not configured, so approval cannot be recorded.",
    };
  }

  // The claim is also the concurrency guard: one caller moves the order into
  // `proof_approved` and only that caller captures. `proof_approved` is accepted
  // as an entry state for one reason -- a capture that failed after the status
  // flipped leaves an approved order with its authorization intact, and until
  // now nothing but the daily reconcile pass could retry it, so an operator had
  // no way to finish the job. A settled payment is excluded from the claim, so a
  // second call cannot capture twice.
  const { data: order } = await supabase
    .from("orders")
    .update({ status: "proof_approved" })
    .eq("id", orderId)
    .in("status", ["proof_sent", "proof_approved"])
    .in("payment_status", ["pending", "authorized", "invoiced"])
    .select("id, total_cents")
    .maybeSingle<OrderRow>();
  if (!order) {
    const { data: existing } = await supabase
      .from("orders")
      .select("id, status")
      .eq("id", orderId)
      .maybeSingle<{ id: string; status: string }>();
    if (!existing) return { ok: false, error: "Order not found." };
    // The row exists but the claim did not match: either the status has moved
    // past approval, or the money is already settled and there is nothing to
    // capture.
    return existing.status === "proof_sent"
      ? {
          ok: false,
          error: "This order's payment is already settled, so it cannot be approved again.",
        }
      : { ok: false, error: "This order is not waiting for proof approval." };
  }

  const { data: payment } = await supabase
    .from("payments")
    .select("provider_ref, amount_cents")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<PaymentRow>();

  // Every write from here on carries money: the capture, the record of it, and
  // the audit line. PostgREST reports a failure in the result rather than
  // throwing, so a discarded `error` used to leave a captured card with
  // `payments.status` still `authorized` and nothing in the log to say so.
  const db = createWriteTracker((label, error) =>
    console.error(`approve (${orderId}): ${label} failed`, error),
  );

  if (payment?.provider_ref && payment.provider !== "stripe_invoice") {
    const amount = captureAmountCents(order.total_cents, payment.amount_cents);
    const result = await capturePaymentIntent(payment.provider_ref, amount ?? undefined);
    // "Already captured" is the money being in, seen from here: a retry of a
    // capture that landed before its record did, or two callers racing one
    // authorization. Anything else means the card was not charged, and the order
    // goes back to `proof_sent` so it can be tried again.
    const settled = result.ok || /already been captured/i.test(result.error ?? "");
    if (!settled) {
      await db.write(
        "orders.revert",
        supabase
          .from("orders")
          .update({ status: "proof_sent" })
          .eq("id", orderId)
          .eq("status", "proof_approved"),
      );
      if (db.failed) {
        return {
          ok: false,
          error: `${result.error ?? "The capture failed."} This order could not be moved back to proof_sent either, so it is approved with an uncaptured authorization. Reconcile it before printing.`,
        };
      }
      return result;
    }
    await db.write(
      "payments.paid",
      supabase
        .from("payments")
        .update({ status: "paid" })
        .eq("provider_ref", payment.provider_ref),
    );
  }

  // M5: an order with no payment row has no authorization at all -- claiming
  // one ("authorized") is wrong. Such orders owe nothing (e.g. staff-created
  // demo/manual orders), so they settle as paid. Invoice-backed orders keep
  // their invoiced state until the invoice webhook reports it paid.
  const invoiceBacked = payment?.provider === "stripe_invoice";
  await db.write(
    "orders.payment_status",
    supabase
      .from("orders")
      .update({ payment_status: invoiceBacked ? "invoiced" : "paid" })
      .eq("id", orderId),
  );
  await db.write(
    "order_events.proof_approved",
    supabase.from("order_events").insert({
      order_id: orderId,
      status: "proof_approved",
      actor: options.actor ?? null,
      note: options.manualByStaff
        ? "Payment captured manually by staff before customer approval."
        : "Proof approved by customer; payment captured.",
    }),
  );

  // The card is captured at this point either way. Saying so is the honest
  // answer: the caller must not read a failed record as "nothing happened" and
  // capture again, and the daily reconcile pass repairs it from the other side.
  if (db.failed) {
    return {
      ok: false,
      error:
        "The payment was captured, but this order's records did not update. Do not capture again: the daily reconciliation pass repairs it, or fix it by hand.",
    };
  }

  const email = await buyerEmail(orderId);
  if (email) {
    await sendTransactionalEmail({
      to: email,
      subject: `Proof approved for order ${orderId.slice(0, 8)}`,
      react: ConfirmationEmail({
        orderId,
        productName: await orderProductName(supabase, orderId),
      }),
    });
  }

  return { ok: true };
}

export async function autoApproveOverdueProofs(): Promise<{
  approved: number;
  error?: string;
}> {
  const supabase = await serviceClient();
  if (!supabase) return { approved: 0, error: "Database is not configured." };

  const days = Number(process.env.AUTO_APPROVE_DAYS);
  const cutoff = new Date(
    Date.now() - (Number.isFinite(days) && days > 0 ? days : 3) * 86400_000,
  ).toISOString();

  const { data: overdue } = await supabase
    .from("orders")
    .select("id")
    .eq("status", "proof_sent")
    .lt("proof_sent_at", cutoff)
    .limit(50);

  let approved = 0;
  for (const row of overdue ?? []) {
    const result = await approveAndCapture(row.id);
    if (result.ok) approved++;
  }
  return { approved };
}
