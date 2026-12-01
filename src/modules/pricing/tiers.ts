import type { PricingProduct } from "./engine";

export type Tier = { min: number; max: number; unitPriceCents: number };

export function getTier(product: PricingProduct, quantity: number): Tier | null {
  return (
    product.tiers.find((t) => quantity >= t.min && quantity <= t.max) ?? null
  );
}

export function nextTier(
  product: PricingProduct,
  quantity: number,
): Tier | null {
  const current = getTier(product, quantity);
  if (!current) return null;
  const sorted = [...product.tiers].sort((a, b) => a.min - b.min);
  return sorted.find((t) => t.min > current.min) ?? null;
}

export function quantityNeededForNextTier(
  product: PricingProduct,
  quantity: number,
): number | null {
  const next = nextTier(product, quantity);
  if (!next) return null;
  return Math.max(next.min - quantity, 1);
}
