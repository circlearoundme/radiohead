export type PricingProduct = {
  slug: string;
  basePriceCents: number;
  tiers: { min: number; max: number; unitPriceCents: number }[];
};

export type PricingOption = {
  name: string;
  value: string;
  priceModifierCents: number;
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
};
