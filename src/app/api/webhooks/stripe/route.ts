import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/modules/payments/gateway";

export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return NextResponse.json(
      { error: "Stripe is not configured." },
      { status: 503 },
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  const payload = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (orderId && url && key && session.payment_status === "paid") {
      const { createClient } = await import("@supabase/supabase-js");
      const supabase = createClient(url, key);
      await supabase
        .from("orders")
        .update({ payment_status: "paid" })
        .eq("id", orderId);
      await supabase.from("payments").insert({
        order_id: orderId,
        provider: "stripe",
        provider_ref: session.id,
        amount_cents: session.amount_total ?? 0,
        status: "paid",
      });
    }
  }

  return NextResponse.json({ received: true });
}
