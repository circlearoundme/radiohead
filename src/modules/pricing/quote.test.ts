import { describe, expect, it } from "vitest";
import { customSizeMultiplier, quoteProduct } from "./quote";
import { products } from "@/modules/catalog/products";

const flyers = products.find((p) => p.slug === "flyers")!;
const base = {
  quantity: 250,
  options: { stock: "135g-silk", finish: "none" } as Record<string, string>,
};

describe("customSizeMultiplier", () => {
  it("multiplies by area tiers", () => {
    expect(customSizeMultiplier(100, 100)).toBe(1);
    expect(customSizeMultiplier(250, 250)).toBe(1.5);
    expect(customSizeMultiplier(500, 500)).toBe(2);
    expect(customSizeMultiplier(1000, 1000)).toBe(3);
    expect(customSizeMultiplier(3000, 2000)).toBe(4);
  });
});

describe("quoteProduct turnaround and delivery", () => {
  it("keeps the express uplift as its own component", () => {
    const q = quoteProduct(flyers, { ...base, turnaround: "express" });
    expect(q.subtotalCents).toBe(2500);
    expect(q.expressCents).toBe(875);
    expect(q.totalCents).toBe(3375);
    expect(q.totalCents).toBe(q.subtotalCents + q.expressCents + q.deliveryCents);
  });

  it("starts with no express uplift and no top-up", () => {
    const q = quoteProduct(flyers, base);
    expect(q.expressCents).toBe(0);
    expect(q.minOrderTopUpCents).toBe(0);
  });

  it("adds the courier fee on top of pieces and express", () => {
    const q = quoteProduct(flyers, { ...base, turnaround: "express", delivery: "courier" });
    expect(q.deliveryCents).toBeGreaterThan(0);
    expect(q.totalCents).toBe(q.subtotalCents + q.expressCents + q.deliveryCents);
  });
});

describe("quoteProduct", () => {
  it("prices from the matching tier with option deltas", () => {
    const q = quoteProduct(flyers, base);
    expect(q.unitPriceCents).toBe(10);
    expect(q.subtotalCents).toBe(2500);
    expect(q.totalCents).toBe(2500);
    expect(q.sizeMultiplier).toBe(1);
  });

  it("applies the selected standard size surcharge", () => {
    const a5 = quoteProduct(flyers, { ...base, size: "a5" });
    expect(a5.unitPriceCents).toBe(14);
    const a4 = quoteProduct(flyers, { ...base, size: "a4" });
    expect(a4.unitPriceCents).toBe(20);
  });

  it("rejects an unknown size", () => {
    expect(() => quoteProduct(flyers, { ...base, size: "nope" })).toThrow(
      "Unknown size.",
    );
  });

  it("applies the custom size multiplier to the tier unit price", () => {
    const q = quoteProduct(flyers, {
      ...base,
      customSize: { widthMm: 500, heightMm: 500 },
    });
    expect(q.unitPriceCents).toBe(20);
    expect(q.subtotalCents).toBe(5000);
  });

  it("applies the express multiplier to the subtotal", () => {
    const q = quoteProduct(flyers, { ...base, turnaround: "express" });
    expect(q.totalCents).toBe(Math.round(2500 * 1.35));
  });

  it("rejects incomplete options", () => {
    expect(() =>
      quoteProduct(flyers, { quantity: 250, options: { stock: "135g-silk" } }),
    ).toThrow("Every option");
  });

  it("rejects unknown option values", () => {
    expect(() =>
      quoteProduct(flyers, {
        quantity: 250,
        options: { stock: "gold", finish: "none" },
      }),
    ).toThrow("Every option");
  });

  it("rejects quantities outside the tiers", () => {
    expect(() =>
      quoteProduct(flyers, { quantity: 99999, options: base.options }),
    ).toThrow("tiers");
  });
});
