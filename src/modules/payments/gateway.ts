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

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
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
      ...(req.price.turnaroundMultiplier > 1
        ? [
            {
              quantity: 1,
              price_data: {
                currency: req.currency.toLowerCase(),
                unit_amount: req.price.totalCents - req.price.subtotalCents,
                product_data: {
                  name: "Express turnaround",
                },
              },
            },
          ]
        : []),
    ],
    metadata: { orderId: req.orderId },
    success_url: req.successUrl,
    cancel_url: req.cancelUrl,
  });

  return session.url;
}
