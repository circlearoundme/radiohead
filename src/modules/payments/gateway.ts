import Stripe from "stripe";
import type { Product } from "@/modules/catalog/products";
import { vatFromGross } from "@/modules/pricing/tax";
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

// Stripe Tax is opt-in: flip STRIPE_TAX_ENABLED=true only after registering
// for Stripe Tax in the dashboard. While off, quoted totals (VAT-inclusive)
// are charged as-is and tax stays our own 21% calculation.
export function stripeTaxEnabled(): boolean {
  return process.env.STRIPE_TAX_ENABLED === "true";
}

// With Stripe Tax on, line items must be net (tax-exclusive) so Stripe can
// compute VAT on top. Without it, amounts are charged as quoted (incl. VAT).
function taxAwareAmount(grossCents: number): number {
  if (!stripeTaxEnabled()) return grossCents;
  return vatFromGross(grossCents).netCents;
}

type Line = Stripe.Checkout.SessionCreateParams.LineItem;

// H3: the charge must equal the quoted total. Build the lines explicitly:
// pieces + express uplift + courier delivery, with a catch-all so the sum
// can never drift from totalCents.
export function buildOrderLines(
  product: Product,
  price: PriceBreakdown,
  specs: Record<string, unknown>,
  currency: string,
): Line[] {
  const piecesCents = price.unitPriceCents * price.quantity;
  const expressCents =
    price.turnaroundMultiplier > 1 ? price.subtotalCents - piecesCents : 0;
  const deliveryCents =
    (price as { deliveryCents?: number }).deliveryCents ?? 0;
  const namedCents = piecesCents + expressCents + deliveryCents;
  const adjustmentCents = price.totalCents - namedCents;

  const extraLine = (cents: number, name: string): Line => ({
    quantity: 1,
    price_data: {
      currency: currency.toLowerCase(),
      unit_amount: Math.max(0, taxAwareAmount(cents)),
      product_data: { name },
    },
  });

  const line_items: Line[] = [
    {
      quantity: price.quantity,
      price_data: {
        currency: currency.toLowerCase(),
        unit_amount: Math.max(0, taxAwareAmount(price.unitPriceCents)),
        product_data: {
          name: product.name,
          description: `${specs.size ?? ""} · ${price.quantity} pcs`,
        },
      },
    },
  ];
  if (expressCents > 0) line_items.push(extraLine(expressCents, "Express turnaround"));
  if (deliveryCents > 0) line_items.push(extraLine(deliveryCents, "Courier delivery"));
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
      // Let B2B buyers attach their VAT ID at checkout.
      tax_id_collection: { enabled: true },
      ...(stripeTaxEnabled()
        ? { automatic_tax: { enabled: true } as const }
        : {}),
      metadata: { orderId: req.orderId },
      success_url: req.successUrl,
      cancel_url: req.cancelUrl,
    },
    // One session per order: retries of the same placement return the same
    // session instead of creating duplicates.
    { idempotencyKey: `checkout:${req.orderId}` },
  );

  return session.url;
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
    for (const line of lines) {
      await stripe.invoiceItems.create({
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
      });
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
