import { describe, expect, it } from "vitest";
import { createOrderSchema, quoteOrder } from "./create";

const baseOrder = {
  slug: "flyers",
  size: "a5",
  options: { stock: "135g-silk", finish: "none" },
  quantity: 250,
  turnaround: "standard",
  file: { name: "flyer.pdf", pageCount: 2 },
};

describe("quoteOrder", () => {
  it("prices a valid order", () => {
    const { price, specs } = quoteOrder(baseOrder);
    expect(price.quantity).toBe(250);
    expect(price.unitPriceCents).toBe(14);
    expect(price.totalCents).toBe(3500);
    expect(specs.file.pageCount).toBe(2);
  });

  it("rejects unknown products", () => {
    expect(() => quoteOrder({ ...baseOrder, slug: "nope" })).toThrow("Unknown product");
  });

  it("rejects unknown sizes and options", () => {
    expect(() => quoteOrder({ ...baseOrder, size: "a0" })).toThrow("Unknown size");
    expect(() =>
      quoteOrder({ ...baseOrder, options: { stock: "gold", finish: "none" } }),
    ).toThrow();
  });
});

describe("createOrderSchema", () => {
  it("accepts a well-formed order", () => {
    expect(createOrderSchema.safeParse(baseOrder).success).toBe(true);
  });

  it("rejects bad quantities", () => {
    const bad = { ...baseOrder, quantity: 0 };
    expect(createOrderSchema.safeParse(bad).success).toBe(false);
  });
});
