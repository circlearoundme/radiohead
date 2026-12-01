import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/modules/payments/gateway";

async function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key);
}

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
    const supabase = await serviceClient();

    if (orderId && supabase) {
      const { data: order } = await supabase
        .from("orders")
        .select("id, status")
        .eq("id", orderId)
        .maybeSingle();

      if (order && order.status === "awaiting_payment") {
        const { data: payment } = await supabase
          .from("payments")
          .select("provider_ref")
          .eq("order_id", orderId)
          .maybeSingle();

        const intentRef =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : (session.payment_intent?.id ?? null);

        if (payment) {
          await supabase
            .from("payments")
            .update({
              provider_ref: intentRef ?? payment.provider_ref,
              amount_cents: session.amount_total ?? 0,
              status: "authorized",
            })
            .eq("provider_ref", payment.provider_ref);
        } else {
          await supabase.from("payments").insert({
            order_id: orderId,
            provider: "stripe",
            provider_ref: intentRef ?? session.id,
            amount_cents: session.amount_total ?? 0,
            status: "authorized",
          });
        }

        await supabase
          .from("orders")
          .update({ status: "paid_on_hold", payment_status: "authorized" })
          .eq("id", orderId);
        await supabase.from("order_events").insert({
          order_id: orderId,
          status: "paid_on_hold",
          note: `Payment authorized (event ${event.id}), held until proof approval.`,
        });
      }
    }
  }

  return NextResponse.json({ received: true });
}
