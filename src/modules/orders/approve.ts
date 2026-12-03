import { captureAmountCents } from "./capture";
import { capturePaymentIntent } from "@/modules/payments/gateway";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { ConfirmationEmail } from "@/modules/emails/templates/proof-email";

async function orderProductName(supabase: NonNullable<Awaited<ReturnType<typeof serviceClient>>>, orderId: string): Promise<string> {
  const { data } = await supabase
    .from("order_items")
    .select("product_id")
    .eq("order_id", orderId)
    .limit(1)
    .maybeSingle();
  return data?.product_id ?? "your order";
}

type OrderRow = {
  id: string;
  status: string;
  total_cents: number;
};

type PaymentRow = {
  provider_ref: string;
  amount_cents: number;
};

async function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key);
}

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

  const { data: order } = await supabase
    .from("orders")
    .update({ status: "proof_approved" })
    .eq("id", orderId)
    .eq("status", "proof_sent")
    .select("id, total_cents")
    .maybeSingle<OrderRow>();
  if (!order) {
    const { data: existing } = await supabase
      .from("orders")
      .select("id")
      .eq("id", orderId)
      .maybeSingle();
    return existing
      ? { ok: false, error: "This order is not waiting for proof approval." }
      : { ok: false, error: "Order not found." };
  }

  const { data: payment } = await supabase
    .from("payments")
    .select("provider_ref, amount_cents")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<PaymentRow>();

  if (payment?.provider_ref) {
    const amount = captureAmountCents(order.total_cents, payment.amount_cents);
    const result = await capturePaymentIntent(payment.provider_ref, amount ?? undefined);
    if (!result.ok) {
      await supabase
        .from("orders")
        .update({ status: "proof_sent" })
        .eq("id", orderId)
        .eq("status", "proof_approved");
      return result;
    }
    await supabase
      .from("payments")
      .update({ status: "paid" })
      .eq("provider_ref", payment.provider_ref);
  }

  await supabase
    .from("orders")
    .update({ payment_status: payment ? "paid" : "authorized" })
    .eq("id", orderId);
  await supabase.from("order_events").insert({
    order_id: orderId,
    status: "proof_approved",
    actor: options.actor ?? null,
    note: options.manualByStaff
      ? "Payment captured manually by staff before customer approval."
      : "Proof approved by customer; payment captured.",
  });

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
