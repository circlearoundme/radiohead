import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { siteUrl } from "@/lib/site-url";
import { getStripe } from "@/modules/payments/gateway";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { OrderConfirmationEmail } from "@/modules/emails/templates/order-confirmation-email";

async function orderStatus(
  supabase: NonNullable<Awaited<ReturnType<typeof serviceClient>>>,
  orderId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("orders")
    .select("status")
    .eq("id", orderId)
    .maybeSingle();
  return (data?.status as string) ?? null;
}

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

  // M2: when the database is unreachable or a write fails, answer 5xx so
  // Stripe retries the event instead of silently losing it.
  let dbFailure = false;

  // Idempotency (0019): claim the event id first. If the insert returns no
  // row, this event was already processed (retry or concurrent delivery) --
  // acknowledge and touch nothing. If a later write fails, the claim is
  // released again before the 5xx so Stripe's retry can reprocess.
  const HANDLED_TYPES = new Set([
    "checkout.session.completed",
    "payment_intent.payment_failed",
    "checkout.session.expired",
    "charge.refunded",
    "invoice.paid",
    "invoice.payment_failed",
  ]);
  let claimClient: Awaited<ReturnType<typeof serviceClient>> = null;
  if (HANDLED_TYPES.has(event.type)) {
    claimClient = await serviceClient();
    if (!claimClient) {
      return NextResponse.json(
        { error: "The database is unreachable; retry this event." },
        { status: 503 },
      );
    }
    const { data: claimed, error: claimError } = await claimClient
      .from("processed_events")
      .insert({ event_id: event.id, event_type: event.type })
      .select("event_id")
      .maybeSingle();
    // A repeat delivery collides with the primary key (23505): that is the
    // idempotency working, so acknowledge it and let Stripe stop retrying.
    // Treating it as a database failure made Stripe retry every duplicate for
    // days. Anything else here really does mean the claim was not recorded.
    if (claimError?.code === "23505") {
      return NextResponse.json({ received: true });
    }
    if (claimError) {
      return NextResponse.json(
        { error: "Could not record the event; retry this event." },
        { status: 503 },
      );
    }
    if (!claimed) {
      // Already processed once -- duplicate delivery, no-op.
      return NextResponse.json({ received: true });
    }
  }

  if (event.type === "checkout.session.completed") {
    const supabase = await serviceClient();
    if (!supabase) dbFailure = true;

    // Plan requirement: take the state from the object that owns it,
    // retrieved fresh -- a late or duplicate event must not write stale
    // state. If the retrieval fails, 5xx so Stripe retries.
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.retrieve(
        (event.data.object as Stripe.Checkout.Session).id,
      );
    } catch {
      return NextResponse.json(
        { error: "Could not retrieve the session." },
        { status: 500 },
      );
    }
    const orderId = session.metadata?.orderId;

    if (orderId && supabase) {
      const { data: order } = await supabase
        .from("orders")
        .select("id, status")
        .eq("id", orderId)
        .maybeSingle();

      // M1: a declined first card attempt marks the order payment_failed;
      // the completed session of a later attempt must still be processed.
      if (order && ["awaiting_payment", "payment_failed", "payment_expired"].includes(order.status)) {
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
          .select("products(name)")
          .eq("order_id", orderId)
          .limit(1)
          .maybeSingle();
        const productName =
          (item?.products as unknown as { name: string } | null)?.name ??
          "your print";
        const email = await buyerEmail(orderId);
        if (email) {
          // M6: absolute link; NEXT_PUBLIC_SITE_URL or the Vercel URL.
          const site = siteUrl();
          const { data: orderRow } = await supabase
            .from("orders")
            .select("access_token")
            .eq("id", orderId)
            .maybeSingle();
          const trackQuery = orderRow?.access_token
            ? `?t=${orderRow.access_token}`
            : "";
          await sendTransactionalEmail({
            to: email,
            subject: `Order confirmed — ${productName} (${orderId.slice(0, 8)})`,
            react: OrderConfirmationEmail({
              orderId,
              productName,
              totalFormatted: ((session.amount_total ?? 0) / 100).toFixed(2) + " EUR",
              trackUrl: site ? `${site}/orders/${orderId}${trackQuery}` : `/orders/${orderId}${trackQuery}`,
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
    if (!supabase) dbFailure = true;
    if (supabase) {
      const { data: payment } = await supabase
        .from("payments")
        .select("order_id")
        .eq("provider_ref", charge.payment_intent as string)
        .maybeSingle();
      if (payment) {
        // M4: keep the order's real status in the event; only mark the
        // payment fully refunded when the whole amount is back.
        const fully = charge.amount_refunded >= charge.amount;
        await supabase
          .from("payments")
          .update({ status: fully ? "refunded" : "paid" })
          .eq("order_id", payment.order_id);
        const { data: order } = await supabase
          .from("orders")
          .select("status")
          .eq("id", payment.order_id)
          .maybeSingle();
        await supabase.from("order_events").insert({
          order_id: payment.order_id,
          status: (order?.status as string) ?? "canceled",
          note: `${fully ? "Refund" : "Partial refund"} issued (event ${event.id}).`,
        });
      }
    }
  }

  // B2B invoices: the order's money state follows the invoice. The order's
  // workflow status stays with staff -- an invoice settling does not move the
  // job through prepress, printing or ready.
  if (event.type === "invoice.paid") {
    const invoice = event.data.object as Stripe.Invoice;
    const orderId = invoice.metadata?.orderId;
    const supabase = await serviceClient();
    if (!supabase) dbFailure = true;
    if (orderId && supabase) {
      await supabase
        .from("payments")
        .update({ status: "paid" })
        .eq("provider_ref", invoice.id);
      await supabase
        .from("orders")
        .update({ payment_status: "paid" })
        .eq("id", orderId);
      await supabase.from("order_events").insert({
        order_id: orderId,
        status: (await orderStatus(supabase, orderId)) ?? "awaiting_payment",
        note: `Invoice ${invoice.number ?? invoice.id} paid (event ${event.id}).`,
      });
    }
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const orderId = invoice.metadata?.orderId;
    const supabase = await serviceClient();
    if (!supabase) dbFailure = true;
    if (orderId && supabase) {
      await supabase
        .from("orders")
        .update({ payment_status: "failed" })
        .eq("id", orderId);
      await supabase.from("order_events").insert({
        order_id: orderId,
        status: (await orderStatus(supabase, orderId)) ?? "awaiting_payment",
        note: `Invoice payment failed (event ${event.id}); Stripe retries automatically.`,
      });
    }
  }

  if (dbFailure) {
    // Release the claim so Stripe's retry can process the event.
    if (claimClient) {
      await claimClient.from("processed_events").delete().eq("event_id", event.id);
    }
    return NextResponse.json(
      { error: "The database is unreachable; retry this event." },
      { status: 503 },
    );
  }

  return NextResponse.json({ received: true });
}
