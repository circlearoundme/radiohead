import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { siteUrl } from "@/lib/site-url";
import { getStripe, sessionSettled } from "@/modules/payments/gateway";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { OrderConfirmationEmail } from "@/modules/emails/templates/order-confirmation-email";
import { createWriteTracker } from "@/lib/db-write";
import { supabaseServiceClient as serviceClient } from "@/lib/supabase/service";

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

  // M2: when the database is unreachable or a write fails, answer 5xx so Stripe
  // retries the event instead of silently losing it. `db` is the whole mechanism:
  // every write below is awaited through it, because a discarded PostgREST error
  // used to leave the handler answering 200 with the state change missing -- and
  // the event already claimed, so Stripe never came back.
  const db = createWriteTracker((label, error) =>
    console.error(`stripe webhook ${event.type} (${event.id}): ${label} failed`, error),
  );

  // Idempotency (0019): claim the event id first. If the insert returns no
  // row, this event was already processed (retry or concurrent delivery) --
  // acknowledge and touch nothing. If a later write fails, the claim is
  // released again before the 5xx so Stripe's retry can reprocess.
  const HANDLED_TYPES = new Set([
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "payment_intent.payment_failed",
    "checkout.session.expired",
    "charge.refunded",
    "charge.dispute.created",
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

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const supabase = await serviceClient();
    if (!supabase) db.fail("client");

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
        .select("id, status, total_cents")
        .eq("id", orderId)
        .maybeSingle();

      // A session completes when the customer confirms, which is not the same
      // moment the money arrives: Stripe sends `checkout.session.completed` with
      // `payment_status = 'unpaid'` for the delayed-notification methods (SEPA,
      // bank transfer, and the vouchers) and `async_payment_succeeded` once they
      // settle. Advancing on completion alone recorded an authorization that did
      // not exist, mailed "payment authorized" to someone who had not paid, and
      // left a proof flow that could only fail its capture. A session that is not
      // paid yet is recorded and left in `awaiting_payment`; the settlement event
      // is what moves it.
      if (order && !sessionSettled(session)) {
        await db.write(
          "order_events.awaiting_settlement",
          supabase.from("order_events").insert({
            order_id: orderId,
            status: order.status as string,
            note: `Checkout completed but no money has arrived yet (${(session.payment_method_types ?? []).join(", ") || "delayed payment method"}, event ${event.id}). The order advances when Stripe reports settlement.`,
          }),
        );
      } else if (order && ["awaiting_payment", "payment_failed", "payment_expired"].includes(order.status)) {
        // A1: the amount Stripe actually authorized has to equal the amount the
        // order says it costs. A promotion code, a hand-edited session or a
        // price change between quote and payment all broke that silently: the
        // order advanced as paid while `payments.amount_cents` recorded less.
        // The payment is still recorded (the customer's money is real), and the
        // difference is written where staff will see it.
        const charged = session.amount_total ?? 0;
        if (charged !== order.total_cents) {
          console.error(
            `stripe webhook ${event.id}: amount mismatch for order ${orderId}: charged ${charged}, ordered ${order.total_cents}`,
          );
        }
        const guestEmail = session.customer_details?.email ?? null;
        if (guestEmail) {
          await db.write(
            "orders.guest_email",
            supabase.from("orders").update({ guest_email: guestEmail }).eq("id", orderId),
          );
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
          await db.write(
            "payments.authorized",
            supabase
              .from("payments")
              .update({
                provider_ref: intentRef ?? payment.provider_ref,
                amount_cents: session.amount_total ?? 0,
                status: "authorized",
              })
              .eq("provider_ref", payment.provider_ref),
          );
        } else {
          const { error: insertError } = await supabase.from("payments").insert({
            order_id: orderId,
            provider: "stripe",
            provider_ref: intentRef ?? session.id,
            amount_cents: session.amount_total ?? 0,
            status: "authorized",
          });
          // 0029 makes one payment row per order the schema's job. A pending
          // checkout that lands here means the row appeared between the read
          // above and this insert, so a 23505 is the same retry the other branch
          // handles: refresh the row rather than leaving it pointing at the
          // PaymentIntent the customer abandoned, which no capture could use.
          if (insertError?.code === "23505") {
            await db.write(
              "payments.reauthorized",
              supabase
                .from("payments")
                .update({
                  ...(intentRef ? { provider_ref: intentRef } : {}),
                  amount_cents: session.amount_total ?? 0,
                  status: "authorized",
                })
                .eq("order_id", orderId)
                .eq("provider", "stripe"),
            );
          } else if (insertError) {
            db.fail("payments.insert", insertError);
          }
        }

        await db.write(
          "orders.paid_on_hold",
          supabase
            .from("orders")
            .update({ status: "paid_on_hold", payment_status: "authorized" })
            .eq("id", orderId),
        );
        if (charged !== order.total_cents) {
          await db.write(
            "order_events.amount_mismatch",
            supabase.from("order_events").insert({
              order_id: orderId,
              status: "paid_on_hold",
              note: `Amount mismatch: Stripe authorized ${(charged / 100).toFixed(2)} EUR against an order total of ${(order.total_cents / 100).toFixed(2)} EUR (event ${event.id}). Check the payment before printing.`,
            }),
          );
        }
        await db.write(
          "order_events.paid_on_hold",
          supabase.from("order_events").insert({
            order_id: orderId,
            status: "paid_on_hold",
            note: `Payment authorized (event ${event.id}), held until proof approval.`,
          }),
        );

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
        await db.write(
          "orders.payment_failed",
          supabase
            .from("orders")
            .update({ status: "payment_failed", payment_status: "failed" })
            .eq("id", orderId),
        );
        await db.write(
          "order_events.payment_failed",
          supabase.from("order_events").insert({
            order_id: orderId,
            status: "payment_failed",
            note: `Payment failed: ${intent.last_payment_error?.message ?? "declined by the bank"} (event ${event.id}).`,
          }),
        );
      }
    }
  }

  // The delayed-notification methods report settlement failure with their own
  // event; without this the order sat in `awaiting_payment` forever and the
  // desk had no record of why.
  if (event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    const supabase = await serviceClient();
    if (!supabase) db.fail("client");
    if (orderId && supabase) {
      const { data: order } = await supabase
        .from("orders")
        .select("id, status")
        .eq("id", orderId)
        .maybeSingle();
      if (order && (order.status === "awaiting_payment" || order.status === "payment_failed")) {
        await db.write(
          "orders.async_payment_failed",
          supabase
            .from("orders")
            .update({ status: "payment_failed", payment_status: "failed" })
            .eq("id", orderId),
        );
        await db.write(
          "order_events.async_payment_failed",
          supabase.from("order_events").insert({
            order_id: orderId,
            status: "payment_failed",
            note: `The delayed payment did not settle (${(session.payment_method_types ?? []).join(", ") || "delayed payment method"}, event ${event.id}). The order needs another payment method.`,
          }),
        );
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
        await db.write(
          "orders.payment_expired",
          supabase
            .from("orders")
            .update({ status: "payment_expired" })
            .eq("id", orderId),
        );
        await db.write(
          "order_events.payment_expired",
          supabase.from("order_events").insert({
            order_id: orderId,
            status: "payment_expired",
            note: `Checkout session expired before payment (event ${event.id}). You can place the order again.`,
          }),
        );
      }
    }
  }

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const supabase = await serviceClient();
    if (!supabase) db.fail("client");
    if (supabase) {
      // A1/A7: a charge with no PaymentIntent (an invoice settled by SEPA, for
      // one) has nothing to match on. The old code compared `provider_ref` to
      // null, matched nothing and reported success.
      const intentRef =
        typeof charge.payment_intent === "string"
          ? charge.payment_intent
          : (charge.payment_intent?.id ?? null);
      if (!intentRef) {
        console.error(
          `stripe webhook ${event.type} (${event.id}): charge ${charge.id} has no payment intent; a refund on it needs manual handling`,
        );
      } else {
        const { data: payment } = await supabase
          .from("payments")
          .select("order_id")
          .eq("provider_ref", intentRef)
          .maybeSingle();
        if (payment) {
          // M4/S5: a partial refund used to overwrite the payment status with
          // "paid", which read as "settled in full" and could downgrade an
          // authorized (not yet captured) payment. The enum gained
          // `partially_refunded` in 0028 so the state says what happened.
          const fully = charge.amount_refunded >= charge.amount;
          await db.write(
            "payments.refunded",
            supabase
              .from("payments")
              .update({ status: fully ? "refunded" : "partially_refunded" })
              .eq("order_id", payment.order_id),
          );
          const { data: order } = await supabase
            .from("orders")
            .select("status")
            .eq("id", payment.order_id)
            .maybeSingle();
          await db.write(
            "order_events.refunded",
            supabase.from("order_events").insert({
              order_id: payment.order_id,
              status: (order?.status as string) ?? "canceled",
              note: `${fully ? "Refund" : "Partial refund"} issued (event ${event.id}).`,
            }),
          );
        }
      }
    }
  }

  // A chargeback is money leaving the account and a job that must not print.
  // Nothing surfaced one before: the order kept its status and the desk never
  // learned. The workflow status is left to staff, the money state is not.
  if (event.type === "charge.dispute.created") {
    const dispute = event.data.object as Stripe.Dispute;
    const supabase = await serviceClient();
    if (!supabase) db.fail("client");
    if (supabase) {
      const chargeId =
        typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;
      let orderId: string | null = null;
      if (chargeId) {
        try {
          const charge = await stripe.charges.retrieve(chargeId);
          const intentRef =
            typeof charge.payment_intent === "string"
              ? charge.payment_intent
              : (charge.payment_intent?.id ?? null);
          if (intentRef) {
            const { data: payment } = await supabase
              .from("payments")
              .select("order_id")
              .eq("provider_ref", intentRef)
              .maybeSingle();
            orderId = payment?.order_id ?? null;
          }
        } catch (e) {
          db.fail("charges.retrieve", {
            message: e instanceof Error ? e.message : "could not read the charge",
          });
        }
      }
      if (orderId) {
        // `disputed` is its own payment state (0031): a chargeback is not a
        // refund -- it may still be won -- and writing "refunded" here made a
        // disputed charge read as settled money going back to the customer.
        await db.write(
          "orders.disputed",
          supabase
            .from("orders")
            .update({ payment_status: "disputed" })
            .eq("id", orderId),
        );
        await db.write(
          "payments.disputed",
          supabase
            .from("payments")
            .update({ status: "disputed" })
            .eq("order_id", orderId),
        );
        await db.write(
          "order_events.disputed",
          supabase.from("order_events").insert({
            order_id: orderId,
            status: (await orderStatus(supabase, orderId)) ?? "canceled",
            note: `Dispute opened (${dispute.reason ?? "no reason given"}, ${((dispute.amount ?? 0) / 100).toFixed(2)} EUR, event ${event.id}). Hold the job and answer in Stripe.`,
          }),
        );
      } else {
        console.error(
          `stripe webhook ${event.type} (${event.id}): dispute ${dispute.id} on charge ${chargeId ?? "unknown"} has no matching order`,
        );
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
    if (!supabase) db.fail("client");
    if (orderId && supabase) {
      await db.write(
        "payments.invoice_paid",
        supabase.from("payments").update({ status: "paid" }).eq("provider_ref", invoice.id),
      );
      await db.write(
        "orders.invoice_paid",
        supabase.from("orders").update({ payment_status: "paid" }).eq("id", orderId),
      );
      await db.write(
        "order_events.invoice_paid",
        supabase.from("order_events").insert({
          order_id: orderId,
          status: (await orderStatus(supabase, orderId)) ?? "awaiting_payment",
          note: `Invoice ${invoice.number ?? invoice.id} paid (event ${event.id}).`,
        }),
      );
    }
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const orderId = invoice.metadata?.orderId;
    const supabase = await serviceClient();
    if (!supabase) db.fail("client");
    if (orderId && supabase) {
      await db.write(
        "orders.invoice_failed",
        supabase.from("orders").update({ payment_status: "failed" }).eq("id", orderId),
      );
      await db.write(
        "order_events.invoice_failed",
        supabase.from("order_events").insert({
          order_id: orderId,
          status: (await orderStatus(supabase, orderId)) ?? "awaiting_payment",
          note: `Invoice payment failed (event ${event.id}); Stripe retries automatically.`,
        }),
      );
    }
  }

  if (db.failed) {
    // Release the claim so Stripe's retry can process the event. A failure here
    // leaves the claim in place, which is the safe side: Stripe retries, the
    // claim makes the retry a no-op, and the missing write is already logged.
    if (claimClient) {
      const { error: releaseError } = await claimClient
        .from("processed_events")
        .delete()
        .eq("event_id", event.id);
      if (releaseError) {
        console.error(
          `stripe webhook ${event.type} (${event.id}): could not release the claim`,
          releaseError,
        );
      }
    }
    return NextResponse.json(
      {
        error: "A database write failed; retry this event.",
        failed: db.failures,
      },
      { status: 503 },
    );
  }

  return NextResponse.json({ received: true });
}
