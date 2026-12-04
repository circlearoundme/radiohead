import { describe, expect, it } from "vitest";
import { mapCatalog } from "./repo";

const rows = {
  products: [
    {
      id: "p1",
      slug: "flyers",
      name: "Flyers",
      tagline: "Slid under doors",
      description: "Silk stock.",
      base_price_cents: 22,
      default_quantity: 250,
      max_quantity: 5000,
      file_hint: "One PDF.",
      image_url: null,
      turnaround: ["standard", "express"],
    },
  ],
  options: [
    { product_id: "p1", name: "size", value: "a5", price_modifier_cents: 4, group_label: "Size", option_label: "A5", metadata: { widthMm: 148, heightMm: 210 } },
    { product_id: "p1", name: "stock", value: "135g-silk", price_modifier_cents: 0, group_label: "Paper stock", option_label: "135 g silk", metadata: null },
    { product_id: "p1", name: "stock", value: "250g-silk", price_modifier_cents: 3, group_label: "Paper stock", option_label: "250 g silk", metadata: null },
  ],
  rules: [
    { product_id: "p1", min_quantity: 500, max_quantity: 9999, unit_price_cents: 8 },
    { product_id: "p1", min_quantity: 100, max_quantity: 499, unit_price_cents: 10 },
  ],
};

describe("mapCatalog", () => {
  it("maps product rows to the Product shape", () => {
    const [product] = mapCatalog(rows);
    expect(product.slug).toBe("flyers");
    // C2: the product id (uuid) must survive mapping so order code can
    // reference products by id.
    expect(product.id).toBe("p1");
    expect(product.sizes[0]).toEqual({
      value: "a5",
      label: "A5",
      widthMm: 148,
      heightMm: 210,
      priceModifierCents: 4,
    });
    expect(product.optionGroups[0].name).toBe("stock");
    expect(product.optionGroups[0].label).toBe("Paper stock");
    expect(product.optionGroups[0].options).toHaveLength(2);
  });

  it("sorts tiers ascending by min quantity", () => {
    const [product] = mapCatalog(rows);
    expect(product.tiers.map((t) => t.min)).toEqual([100, 500]);
  });

  it("keeps sizes and option groups separate", () => {
    const [product] = mapCatalog(rows);
    expect(product.optionGroups.map((g) => g.name)).toEqual(["stock"]);
  });

  it("defaults turnaround to standard when missing", () => {
    const [product] = mapCatalog({
      ...rows,
      products: [{ ...rows.products[0], turnaround: [] }],
    });
    expect(product.turnaround).toEqual(["standard"]);
  });
});
