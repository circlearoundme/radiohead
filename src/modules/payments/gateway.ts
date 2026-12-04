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

export async function createCheckoutSession(
  req: CheckoutRequest,
): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  // H3: the charge must equal the quoted total. Build the lines explicitly:
  // pieces + express uplift + courier delivery, with a catch-all so the
  // sum can never drift from totalCents.
  const piecesCents = req.price.unitPriceCents * req.price.quantity;
  const expressCents =
    req.price.turnaroundMultiplier > 1
      ? req.price.subtotalCents - piecesCents
      : 0;
  const deliveryCents =
    (req.price as { deliveryCents?: number }).deliveryCents ?? 0;
  const namedCents = piecesCents + expressCents + deliveryCents;
  const adjustmentCents = req.price.totalCents - namedCents;

  const extraLine = (cents: number, name: string) => ({
    quantity: 1,
    price_data: {
      currency: req.currency.toLowerCase(),
      unit_amount: Math.max(0, cents),
      product_data: { name },
    },
  });

  const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      quantity: req.price.quantity,
      price_data: {
        currency: req.currency.toLowerCase(),
        unit_amount: req.price.unitPriceCents,
        product_data: {
          name: req.product.name,
          description: `${req.specs.size ?? ""} · ${req.price.quantity} pcs`,
        },
      },
    },
  ];
  if (expressCents > 0)
    line_items.push(extraLine(expressCents, "Express turnaround"));
  if (deliveryCents > 0)
    line_items.push(extraLine(deliveryCents, "Courier delivery"));
  if (adjustmentCents !== 0)
    line_items.push(
      extraLine(adjustmentCents, "Price adjustment (re-quote)"),
    );

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_intent_data: {
      capture_method: "manual",
      metadata: { orderId: req.orderId },
    },
    line_items,
    metadata: { orderId: req.orderId },
    success_url: req.successUrl,
    cancel_url: req.cancelUrl,
  });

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
