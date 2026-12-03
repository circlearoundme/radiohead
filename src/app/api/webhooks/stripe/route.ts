import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/modules/payments/gateway";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { OrderConfirmationEmail } from "@/modules/emails/templates/order-confirmation-email";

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
        const guestEmail = session.customer_details?.email ?? null;
        if (guestEmail) {
          await supabase
            .from("orders")
            .update({ guest_email: guestEmail })
            .eq("id", orderId);
        }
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

        const { data: item } = await supabase
          .from("order_items")
          .select("product_id")
          .eq("order_id", orderId)
          .limit(1)
          .maybeSingle();
        const email = await buyerEmail(orderId);
        if (email) {
          const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
          await sendTransactionalEmail({
            to: email,
            subject: `Order confirmed — ${(item?.product_id ?? "your print")} (${orderId.slice(0, 8)})`,
            react: OrderConfirmationEmail({
              orderId,
              productName: item?.product_id ?? "your print",
              totalFormatted: ((session.amount_total ?? 0) / 100).toFixed(2) + " EUR",
              trackUrl: site ? `${site}/orders/${orderId}` : `/orders/${orderId}`,
            }),
          });
        }
      }
    }
  }

  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const orderId = intent.metadata?.orderId;
    const supabase = await serviceClient();
    if (orderId && supabase) {
      const { data: order } = await supabase
        .from("orders")
        .select("id, status")
        .eq("id", orderId)
        .maybeSingle();
      if (order && (order.status === "awaiting_payment" || order.status === "payment_failed")) {
        await supabase
          .from("orders")
          .update({ status: "payment_failed", payment_status: "failed" })
          .eq("id", orderId);
        await supabase.from("order_events").insert({
          order_id: orderId,
          status: "payment_failed",
          note: `Payment failed: ${intent.last_payment_error?.message ?? "declined by the bank"} (event ${event.id}).`,
        });
      }
    }
  }

  if (event.type === "checkout.session.expired") {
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
        await supabase
          .from("orders")
          .update({ status: "payment_expired" })
          .eq("id", orderId);
        await supabase.from("order_events").insert({
          order_id: orderId,
          status: "payment_expired",
          note: `Checkout session expired before payment (event ${event.id}). You can place the order again.`,
        });
      }
    }
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const supabase = await serviceClient();
    if (supabase) {
      const { data: payment } = await supabase
        .from("payments")
        .select("order_id")
        .eq("provider_ref", charge.payment_intent as string)
        .maybeSingle();
      if (payment) {
        await supabase
          .from("payments")
          .update({ status: "refunded" })
          .eq("order_id", payment.order_id);
        await supabase.from("order_events").insert({
          order_id: payment.order_id,
          status: "ready",
          note: `Refund issued (event ${event.id}).`,
        });
      }
    }
  }

  return NextResponse.json({ received: true });
}
