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
      tagline_lt: null as string | null,
      description_lt: null as string | null,
      base_price_cents: 22,
      default_quantity: 250,
      max_quantity: 5000,
      file_hint: "One PDF.",
      image_url: null,
      turnaround: ["standard", "express"],
    },
  ],
  options: [
    { product_id: "p1", name: "size", value: "a5", price_modifier_cents: 4, group_label: "Size", option_label: "A5", group_label_lt: null as string | null, option_label_lt: null as string | null, metadata: { widthMm: 148, heightMm: 210 } },
    { product_id: "p1", name: "stock", value: "135g-silk", price_modifier_cents: 0, group_label: "Paper stock", option_label: "135 g silk", group_label_lt: null as string | null, option_label_lt: null as string | null, metadata: null },
    { product_id: "p1", name: "stock", value: "250g-silk", price_modifier_cents: 3, group_label: "Paper stock", option_label: "250 g silk", group_label_lt: null as string | null, option_label_lt: null as string | null, metadata: null },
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

  // 0026: the row carries both languages, the rendered product carries one.
  it("renders the Lithuanian column when the locale is lt", () => {
    const [product] = mapCatalog(
      {
        ...rows,
        products: [
          {
            ...rows.products[0],
            tagline_lt: "Pakišamos po durimis",
            description_lt: "Šilkinis popierius.",
          },
        ],
      },
      "lt",
    );

    expect(product.tagline).toBe("Pakišamos po durimis");
    expect(product.description).toBe("Šilkinis popierius.");
  });

  it("falls back to English per field, not per page", () => {
    const [product] = mapCatalog(
      {
        ...rows,
        products: [
          { ...rows.products[0], tagline_lt: "Pakišamos po durimis", description_lt: "" },
        ],
      },
      "lt",
    );

    expect(product.tagline).toBe("Pakišamos po durimis");
    expect(product.description).toBe("Silk stock.");
  });

  it("treats whitespace as untranslated", () => {
    const [product] = mapCatalog(
      { ...rows, products: [{ ...rows.products[0], tagline_lt: "   " }] },
      "lt",
    );
    expect(product.tagline).toBe("Slid under doors");
  });

  it("ignores the Lithuanian columns for an English visitor", () => {
    const [product] = mapCatalog(
      { ...rows, products: [{ ...rows.products[0], tagline_lt: "Pakišamos po durimis" }] },
      "en",
    );
    expect(product.tagline).toBe("Slid under doors");
  });

  it("localizes option and group labels the same way", () => {
    const [product] = mapCatalog(
      {
        ...rows,
        options: rows.options.map((o) =>
          o.name === "stock"
            ? {
                ...o,
                group_label_lt: "Popierius",
                option_label_lt: o.value === "135g-silk" ? "135 g šilkas" : null,
              }
            : o,
        ),
      },
      "lt",
    );

    expect(product.optionGroups[0].label).toBe("Popierius");
    // One option translated, one falling back to the English trade name.
    expect(product.optionGroups[0].options.map((o) => o.label)).toEqual([
      "135 g šilkas",
      "250 g silk",
    ]);
  });

  it("defaults turnaround to standard when missing", () => {
    const [product] = mapCatalog({
      ...rows,
      products: [{ ...rows.products[0], turnaround: [] }],
    });
    expect(product.turnaround).toEqual(["standard"]);
  });
});
