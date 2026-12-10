export type PricingProduct = {
  slug: string;
  basePriceCents: number;
  tiers: { min: number; max: number; unitPriceCents: number }[];
};

export type Turnaround = "standard" | "express";

export const TURNAROUND_MULTIPLIER: Record<Turnaround, number> = {
  standard: 1,
  express: 1.35,
};

export type PriceBreakdown = {
  quantity: number;
  unitPriceCents: number;
  optionsCents: number;
  subtotalCents: number;
  turnaroundMultiplier: number;
  totalCents: number;
  // Named components of `totalCents` that are not pieces, so the Stripe lines
  // and the invoice can say what the customer is paying for. A breakdown
  // stored before these existed has neither, which is what the reader in
  // `payments/gateway` falls back from.
  deliveryCents?: number;
  expressCents?: number;
  minOrderTopUpCents?: number;
};
