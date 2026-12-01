import { describe, expect, it } from "vitest";
import { createOrderSchema, quoteOrder } from "./create";
import type { CreateOrderInput } from "./create";

const baseOrder: CreateOrderInput = {
  slug: "flyers",
  size: "a5",
  options: { stock: "135g-silk", finish: "none" },
  quantity: 250,
  turnaround: "standard",
  file: { name: "flyer.pdf", pageCount: 2 },
};

describe("quoteOrder", () => {
  it("prices a valid order", async () => {
    const { price, specs } = await quoteOrder(baseOrder);
    expect(price.quantity).toBe(250);
    expect(price.unitPriceCents).toBe(14);
    expect(price.totalCents).toBe(3500);
    expect(specs.file.pageCount).toBe(2);
  });

  it("rejects unknown products", async () => {
    await expect(quoteOrder({ ...baseOrder, slug: "nope" })).rejects.toThrow(
      "Unknown product",
    );
  });

  it("rejects unknown sizes and options", async () => {
    await expect(quoteOrder({ ...baseOrder, size: "a0" })).rejects.toThrow(
      "Unknown size",
    );
    await expect(
      quoteOrder({ ...baseOrder, options: { stock: "gold", finish: "none" } }),
    ).rejects.toThrow();
  });

  it("rejects quantities above the product maximum", async () => {
    await expect(
      quoteOrder({ ...baseOrder, slug: "banners", size: "100x150", quantity: 999 }),
    ).rejects.toThrow("Maximum quantity");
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

  it("rejects malformed storage keys", () => {
    expect(
      createOrderSchema.safeParse({ ...baseOrder, storageKey: "../../etc/passwd" })
        .success,
    ).toBe(false);
    expect(
      createOrderSchema.safeParse({
        ...baseOrder,
        storageKey: "a1b2c3/flyer.pdf",
      }).success,
    ).toBe(true);
  });
});
