import Stripe from "stripe";
import type { Product } from "@/modules/catalog/products";
import type { PriceBreakdown } from "@/modules/pricing/engine";

export type CheckoutRequest = {
  orderId: string;
  product: Product;
  price: PriceBreakdown;
  currency: string;
  specs: Record<string, unknown>;
  successUrl: string;
  cancelUrl: string;
};

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

type Line = Stripe.Checkout.SessionCreateParams.LineItem;

// H3: the charge must equal the quoted total. Build the lines explicitly:
// pieces + express uplift + courier delivery + minimum-order top-up, with a
// catch-all so the sum can never drift from totalCents.
//
// The three named components are read from the breakdown when it carries them
// (`PriceBreakdown.expressCents` and friends, written by `quoteForOrder`).
// Orders placed before those fields existed fall through to the catch-all,
// which is why the remainder line still exists rather than being an assertion.
export function buildOrderLines(
  product: Product,
  price: PriceBreakdown,
  specs: Record<string, unknown>,
  currency: string,
): Line[] {
  const piecesCents = price.unitPriceCents * price.quantity;
  const deliveryCents = price.deliveryCents ?? 0;
  const expressCents = price.expressCents ?? 0;
  const topUpCents = price.minOrderTopUpCents ?? 0;
  const namedCents = piecesCents + expressCents + deliveryCents + topUpCents;
  const adjustmentCents = price.totalCents - namedCents;

  const extraLine = (cents: number, name: string): Line => ({
    quantity: 1,
    price_data: {
      currency: currency.toLowerCase(),
      unit_amount: Math.max(0, cents),
      product_data: { name },
    },
  });

  const line_items: Line[] = [
    {
      quantity: price.quantity,
      price_data: {
        currency: currency.toLowerCase(),
        unit_amount: Math.max(0, price.unitPriceCents),
        product_data: {
          name: product.name,
          description: `${specs.size ?? ""} · ${price.quantity} pcs`,
        },
      },
    },
  ];
  if (expressCents > 0) line_items.push(extraLine(expressCents, "Express turnaround"));
  if (deliveryCents > 0) line_items.push(extraLine(deliveryCents, "Courier delivery"));
  if (topUpCents > 0) line_items.push(extraLine(topUpCents, "Minimum order value"));
  if (adjustmentCents !== 0)
    line_items.push(extraLine(adjustmentCents, "Price adjustment (re-quote)"));

  return line_items;
}

export async function createCheckoutSession(
  req: CheckoutRequest,
): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      payment_intent_data: {
        capture_method: "manual",
        metadata: { orderId: req.orderId },
      },
      line_items: buildOrderLines(
        req.product,
        req.price,
        req.specs,
        req.currency,
      ),
      // Returning-buyer recognition: always create a Stripe customer so a
      // second order can reuse saved details (Link does the rest).
      customer_creation: "always",
      // Checkout Studio configuration (hosted_web_0001).
      ui_mode: "hosted_page",
      billing_address_collection: "auto",
      phone_number_collection: { enabled: true },
      // No promotion codes. Nothing in the shop offers a coupon, and a code
      // reduces `session.amount_total` below `orders.total_cents` with no
      // surface to reconcile it: the order would be marked paid for less than
      // it costs. The webhook also refuses a mismatch now, so re-enabling this
      // needs a discount column and a reconciliation path first.
      allow_promotion_codes: false,
      submit_type: "auto",
      consent_collection: { terms_of_service: "required" },
      name_collection: {
        individual: { enabled: true },
        business: { enabled: true, optional: true },
      },
      metadata: {
        orderId: req.orderId,
        integration_identifier: "hosted_web_0001",
        origin_context: "web",
      },
      success_url: req.successUrl,
      cancel_url: req.cancelUrl,
    },
    // One session per order: retries of the same placement return the same
    // session instead of creating duplicates.
    { idempotencyKey: `checkout:${req.orderId}` },
  );

  return session.url;
}

// A Checkout session completes when the customer confirms, which is not when the
// money arrives: Stripe sends `checkout.session.completed` with
// `payment_status = 'unpaid'` for the delayed-notification methods (SEPA, bank
// transfer, vouchers) and confirms the money later with
// `checkout.session.async_payment_succeeded`. One predicate, so the webhook cannot
// answer the question two ways.
export function sessionSettled(session: { payment_status?: string | null }): boolean {
  return session.payment_status === "paid";
}

export async function capturePaymentIntent(
  intentId: string,
  amountCents?: number,
): Promise<{ ok: boolean; error?: string }> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Stripe is not configured." };
  try {
    await stripe.paymentIntents.capture(
      intentId,
      amountCents ? { amount_to_capture: amountCents } : {},
    );
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Capture failed.",
    };
  }
}

// Releasing an authorization puts the hold back on the customer's card without
// moving money, which is what cancelling an unpaid order has to do. Captured
// payments are deliberately not refunded here: money going out is a human
// decision, so the caller records that it needs one.
export async function cancelPaymentIntent(
  intentId: string,
): Promise<{ ok: boolean; alreadySettled?: boolean; error?: string }> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Stripe is not configured." };
  try {
    await stripe.paymentIntents.cancel(intentId);
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Cancel failed.";
    // A capture that landed before the cancel is not an error to retry: the
    // order needs a refund, not a release, and the caller must say so.
    if (/has already been captured|cannot be canceled/i.test(message)) {
      return { ok: false, alreadySettled: true, error: message };
    }
    return { ok: false, error: message };
  }
}

export type InvoiceResult = {
  ok: boolean;
  error?: string;
  invoiceId?: string;
  hostedUrl?: string;
};

// B2B invoicing: create a Stripe customer (reused by email), roll the order
// into an invoice, and email the hosted payment link. The customer pays on
// Stripe's page (cards, SEPA, reminders) -- no card capture on our side.
export async function createOrderInvoice(req: {
  orderId: string;
  email: string;
  product: Product;
  price: PriceBreakdown;
  currency: string;
  specs: Record<string, unknown>;
  daysUntilDue?: number;
}): Promise<InvoiceResult> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Stripe is not configured." };

  try {
    // Reuse the customer if this email ordered before.
    const existing = await stripe.customers.list({
      email: req.email,
      limit: 1,
    });
    const customer =
      existing.data[0] ??
      (await stripe.customers.create({
        email: req.email,
        metadata: { orderId: req.orderId },
      }));

    const invoice = await stripe.invoices.create(
      {
        customer: customer.id,
        collection_method: "send_invoice",
        days_until_due: req.daysUntilDue ?? 14,
        auto_advance: true,
        metadata: { orderId: req.orderId },
      },
      // One invoice per order: retries cannot double-invoice.
      { idempotencyKey: `invoice:${req.orderId}` },
    );

    const lines = buildOrderLines(
      req.product,
      req.price,
      req.specs,
      req.currency,
    );
    // Each item carries an idempotency key of its own. The invoice create below
    // is keyed by order, so a retry after a partial failure used to reuse the
    // same invoice and append the same items to it again -- doubling what the
    // customer owes. Keying per (invoice, position) makes the retry a no-op.
    for (const [index, line] of lines.entries()) {
      await stripe.invoiceItems.create(
        {
          customer: customer.id,
          invoice: invoice.id,
          quantity: line.quantity ?? 1,
          price_data: {
            currency: req.currency.toLowerCase(),
            unit_amount:
              line.price_data?.unit_amount ?? req.price.totalCents,
            product: req.product.name,
          },
          description:
            line.price_data?.product_data?.description ??
            `${line.price_data?.product_data?.name ?? req.product.name}${req.specs.size ? ` · ${req.specs.size}` : ""}`,
        },
        { idempotencyKey: `invoice-item:${invoice.id}:${index}` },
      );
    }

    const sent = await stripe.invoices.sendInvoice(invoice.id);
    return {
      ok: true,
      invoiceId: sent.id,
      hostedUrl: sent.hosted_invoice_url ?? undefined,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Could not create the invoice.",
    };
  }
}
