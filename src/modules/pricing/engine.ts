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

export function calculatePrice(
  product: PricingProduct,
  options: PricingOption[],
  quantity: number,
  turnaround: Turnaround = "standard",
): PriceBreakdown {
  if (quantity < 1) throw new Error("quantity must be at least 1");

  const tier = product.tiers.find((t) => quantity >= t.min && quantity <= t.max);
  const base = tier ? tier.unitPriceCents : product.basePriceCents;
  const optionsCents = options.reduce((sum, o) => sum + o.priceModifierCents, 0);
  const unitPriceCents = base + optionsCents;
  const multiplier = TURNAROUND_MULTIPLIER[turnaround];
  const subtotalCents = unitPriceCents * quantity;

  return {
    quantity,
    unitPriceCents,
    optionsCents,
    subtotalCents,
    turnaroundMultiplier: multiplier,
    totalCents: Math.round(subtotalCents * multiplier),
  };
}
