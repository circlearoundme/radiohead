import { Resend } from "resend";
import type { ReactElement } from "react";

let resend: Resend | null = null;

function client(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  if (!resend) resend = new Resend(key);
  return resend;
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  react: ReactElement;
}): Promise<{ sent: boolean }> {
  const resendClient = client();
  if (!resendClient || !input.to) return { sent: false };

  try {
    await resendClient.emails.send({
      from: process.env.EMAIL_FROM ?? "PrintHub <onboarding@resend.dev>",
      to: input.to,
      subject: input.subject,
      react: input.react,
    });
    return { sent: true };
  } catch {
    return { sent: false };
  }
}

export async function buyerEmail(orderId: string): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);

  const { data: order } = await supabase
    .from("orders")
    .select("buyer_id, guest_email")
    .eq("id", orderId)
    .maybeSingle<{ buyer_id: string | null; guest_email: string | null }>();

  if (order?.buyer_id) {
    const { data } = await supabase.auth.admin.getUserById(order.buyer_id);
    return data?.user?.email ?? order.guest_email ?? null;
  }
  return order?.guest_email ?? null;
}

// Internal heads-up to the shop when a new order lands. The address comes from
// SHOP_NOTIFICATION_EMAIL; no email is sent when it is unset.
export async function sendShopNotification(input: {
  orderId: string;
  productName: string;
  quantity: number;
  totalFormatted: string;
  buyerEmail: string | null;
}): Promise<void> {
  const to = process.env.SHOP_NOTIFICATION_EMAIL;
  if (!to) return;
  const { AdminOrderPlacedEmail } = await import(
    "./templates/admin-order-email"
  );
  await sendTransactionalEmail({
    to,
    subject: `New order ${input.orderId.slice(0, 8)} — ${input.productName}`,
    react: AdminOrderPlacedEmail({
      orderId: input.orderId,
      productName: input.productName,
      quantity: input.quantity,
      totalFormatted: input.totalFormatted,
      buyerEmail: input.buyerEmail,
    }),
  });
}
