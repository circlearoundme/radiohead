import type { Product } from "@/modules/catalog/products";
import { getTier } from "./tiers";
import { TURNAROUND_MULTIPLIER, type Turnaround } from "./engine";
import { deliveryFeeCents, type DeliveryMethod } from "./tax";

export type CustomSize = { widthMm: number; heightMm: number };

export type QuoteInput = {
  quantity: number;
  size?: string;
  options: Record<string, string>;
  customSize?: CustomSize | null;
  turnaround?: Turnaround;
  delivery?: DeliveryMethod;
};

export type Quote = {
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
  deliveryCents: number;
  expressCents: number;
  minOrderTopUpCents: number;
  totalCents: number;
  sizeMultiplier: number;
  turnaroundMultiplier: number;
  tierLabel: string | null;
};

// Exported so the admin UI can display the real ladder (single source of truth).
export const SIZE_TIERS_MM2: { maxAreaMm2: number; multiplier: number }[] = [
  { maxAreaMm2: 10_000, multiplier: 1 },
  { maxAreaMm2: 62_500, multiplier: 1.5 },
  { maxAreaMm2: 250_000, multiplier: 2 },
  { maxAreaMm2: 1_000_000, multiplier: 3 },
  { maxAreaMm2: 6_000_000, multiplier: 4 },
];

export const CUSTOM_SIZE_MAX_MM = 10_000;

export function customSizeMultiplier(widthMm: number, heightMm: number): number {
  const area = Math.abs(widthMm) * Math.abs(heightMm);
  const tier = SIZE_TIERS_MM2.find((t) => area <= t.maxAreaMm2);
  return tier?.multiplier ?? 5;
}

export function quoteProduct(product: Product, input: QuoteInput): Quote {
  const tier = getTier(product, input.quantity);
  const missing: string[] = [];
  const optionList = product.optionGroups.map((g) => {
    const value = input.options[g.name];
    if (!value) {
      missing.push(g.name);
      return null;
    }
    return g.options.find((o) => o.value === value) ?? null;
  });

  if (tier === null || missing.length || optionList.some((o) => o === null)) {
    throw new Error(
      tier === null
        ? "Quantity is outside the available pricing tiers."
        : "Every option must be chosen before a price can be calculated.",
    );
  }

  const size = input.size
    ? product.sizes.find((s) => s.value === input.size)
    : null;
  if (input.size && !size) {
    throw new Error("Unknown size.");
  }

  const baseUnit = tier.unitPriceCents;
  const optionDelta = optionList.reduce(
    (sum, o) => sum + o!.priceModifierCents,
    0,
  );
  const multiplier =
    input.customSize && input.customSize.widthMm > 0 && input.customSize.heightMm > 0
      ? customSizeMultiplier(input.customSize.widthMm, input.customSize.heightMm)
      : 1;

  const unitPriceCents =
    Math.round(baseUnit * multiplier) + optionDelta + (size?.priceModifierCents ?? 0);
  const turnaround = input.turnaround ?? "standard";
  const turnaroundMultiplier = TURNAROUND_MULTIPLIER[turnaround];
  const subtotalCents = unitPriceCents * input.quantity;
  const deliveryCents = deliveryFeeCents(input.delivery);
  // Kept apart from `subtotalCents` on purpose: the express uplift used to be
  // derived as `subtotal * multiplier - subtotal`, which is zero because
  // `subtotal` is already pieces only. The customer's Stripe line then read
  // "Price adjustment (re-quote)" for a charge labelled express.
  const expressCents = Math.round(subtotalCents * turnaroundMultiplier) - subtotalCents;
  const totalCents = subtotalCents + expressCents + deliveryCents;

  return {
    quantity: input.quantity,
    unitPriceCents,
    subtotalCents,
    deliveryCents,
    expressCents,
    minOrderTopUpCents: 0,
    totalCents,
    sizeMultiplier: multiplier,
    turnaroundMultiplier,
    tierLabel: `${tier.min}+ tier`,
  };
}
