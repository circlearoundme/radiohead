import { describe, expect, it } from "vitest";
import { getTier, nextTier, quantityNeededForNextTier } from "./tiers";

const product = {
  slug: "flyers",
  basePriceCents: 22,
  tiers: [
    { min: 1, max: 24, unitPriceCents: 22 },
    { min: 25, max: 99, unitPriceCents: 16 },
    { min: 100, max: 499, unitPriceCents: 10 },
  ],
};

describe("tiers", () => {
  it("finds the tier for a quantity", () => {
    expect(getTier(product, 10)?.unitPriceCents).toBe(22);
    expect(getTier(product, 50)?.unitPriceCents).toBe(16);
    expect(getTier(product, 500)).toBeNull();
  });

  it("finds the next cheaper tier", () => {
    expect(nextTier(product, 10)?.unitPriceCents).toBe(16);
    expect(nextTier(product, 50)?.unitPriceCents).toBe(10);
    expect(nextTier(product, 400)).toBeNull();
  });

  it("computes how many more are needed for the next tier", () => {
    expect(quantityNeededForNextTier(product, 10)).toBe(15);
    expect(quantityNeededForNextTier(product, 90)).toBe(10);
    expect(quantityNeededForNextTier(product, 400)).toBeNull();
  });
});
