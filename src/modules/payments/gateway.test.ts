import { describe, expect, it } from "vitest";
import { buildOrderLines, sessionSettled } from "./gateway";
import { products } from "@/modules/catalog/products";
import type { PriceBreakdown } from "@/modules/pricing/engine";

const flyers = products.find((p) => p.slug === "flyers")!;
const specs = { size: "A5" };

function lineTotal(price: PriceBreakdown): number {
  return buildOrderLines(flyers, price, specs, "EUR").reduce(
    (sum, line) => sum + (line.price_data?.unit_amount ?? 0) * (line.quantity ?? 1),
    0,
  );
}

function lineNames(price: PriceBreakdown): string[] {
  return buildOrderLines(flyers, price, specs, "EUR").map(
    (line) => line.price_data?.product_data?.name ?? "",
  );
}

const base: PriceBreakdown = {
  quantity: 250,
  unitPriceCents: 10,
  optionsCents: 0,
  subtotalCents: 2500,
  turnaroundMultiplier: 1,
  totalCents: 2500,
};

describe("buildOrderLines", () => {
  it("names the express uplift instead of calling it a re-quote", () => {
    const price: PriceBreakdown = {
      ...base,
      turnaroundMultiplier: 1.35,
      expressCents: 875,
      totalCents: 3375,
    };
    expect(lineTotal(price)).toBe(3375);
    expect(lineNames(price)).toContain("Express turnaround");
    expect(lineNames(price)).not.toContain("Price adjustment (re-quote)");
  });

  it("names the minimum-order top-up", () => {
    const price: PriceBreakdown = {
      ...base,
      minOrderTopUpCents: 1500,
      totalCents: 4000,
    };
    expect(lineTotal(price)).toBe(4000);
    expect(lineNames(price)).toContain("Minimum order value");
    expect(lineNames(price)).not.toContain("Price adjustment (re-quote)");
  });

  it("keeps the sum equal to totalCents for a breakdown without the new fields", () => {
    // Orders placed before 0029's sibling change carry a breakdown with no
    // express or top-up component; the remainder line is what keeps the charge
    // honest for them.
    const legacy: PriceBreakdown = { ...base, totalCents: 2900 };
    expect(lineTotal(legacy)).toBe(2900);
    expect(lineNames(legacy)).toContain("Price adjustment (re-quote)");
  });

  it("adds courier delivery as its own line", () => {
    const price: PriceBreakdown = { ...base, deliveryCents: 900, totalCents: 3400 };
    expect(lineTotal(price)).toBe(3400);
    expect(lineNames(price)).toContain("Courier delivery");
  });
});

describe("sessionSettled", () => {
  it("is not settled while the money is still in flight", () => {
    // `unpaid` is what a delayed-notification method reports on
    // `checkout.session.completed`; the funds arrive days later.
    expect(sessionSettled({ payment_status: "unpaid" })).toBe(false);
    expect(sessionSettled({ payment_status: null })).toBe(false);
    expect(sessionSettled({})).toBe(false);
  });

  it("is settled only when Stripe says the payment is paid", () => {
    expect(sessionSettled({ payment_status: "paid" })).toBe(true);
  });
});
