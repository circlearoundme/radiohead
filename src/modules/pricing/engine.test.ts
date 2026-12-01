import { describe, expect, it } from "vitest";
import { calculatePrice } from "./engine";

const product = {
  slug: "flyers-a5",
  basePriceCents: 15,
  tiers: [
    { min: 1, max: 99, unitPriceCents: 15 },
    { min: 100, max: 499, unitPriceCents: 10 },
    { min: 500, max: 9999, unitPriceCents: 8 },
  ],
};

describe("calculatePrice", () => {
  it("uses the matching tier", () => {
    expect(calculatePrice(product, [], 250).unitPriceCents).toBe(10);
  });

  it("adds option modifiers", () => {
    const opts = [{ name: "finish", value: "matte", priceModifierCents: 3 }];
    expect(calculatePrice(product, opts, 100).unitPriceCents).toBe(13);
  });

  it("applies the express multiplier to the total only", () => {
    const std = calculatePrice(product, [], 100);
    const exp = calculatePrice(product, [], 100, "express");
    expect(exp.totalCents).toBe(Math.round(std.subtotalCents * 1.35));
    expect(exp.unitPriceCents).toBe(std.unitPriceCents);
  });

  it("rejects invalid quantities", () => {
    expect(() => calculatePrice(product, [], 0)).toThrow();
  });
});
