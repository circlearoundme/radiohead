import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { en } from "@/i18n/en";
import { DictProvider } from "@/i18n/context";
import { products, type Product } from "@/modules/catalog/products";
import { OrderPage } from "./order-page";

// The configurator rendered the way a server sends it: no effects, no browser.
// That is enough to catch what a refactor of this size breaks quietly -- a
// fieldset that stopped rendering, the upload gate, the review panel appearing
// before there is a file to review.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const product = products[0];

function render(as: Product = product): string {
  return renderToStaticMarkup(
    <DictProvider locale="en" dict={en}>
      <OrderPage product={as} />
    </DictProvider>,
  );
}

describe("OrderPage", () => {
  const html = render();

  it("renders every fieldset of the configurator", () => {
    for (const legend of [
      en.configurator.size,
      en.configurator.quantity,
      en.configurator.turnaround,
      en.configurator.delivery,
      en.configurator.artwork,
      ...product.optionGroups.map((group) => group.label),
    ]) {
      expect(html).toContain(legend);
    }
  });

  it("offers the sizes, the quantity tiers and the price ladders", () => {
    for (const size of product.sizes) expect(html).toContain(size.label);
    for (const tier of product.tiers) expect(html).toContain(`${tier.min}+`);
    for (const group of product.optionGroups) {
      for (const option of group.options) expect(html).toContain(option.label);
    }
  });

  it("gates the upload behind the required options", () => {
    expect(html).toContain(en.configurator.choose);
    expect(html).toContain(en.configurator.chooseMissing);
    expect(html).not.toContain(en.configurator.dropHere);
  });

  it("offers the drop target once nothing is missing", () => {
    const bare = render({ ...product, optionGroups: [] });
    expect(bare).toContain(en.configurator.dropHere);
    expect(bare).not.toContain(en.configurator.chooseMissing);
  });

  it("shows the sidebar summary and leaves the price open", () => {
    expect(html).toContain(en.configurator.orderSummary);
    expect(html).toContain(en.configurator.priceEstimate);
    expect(html).toContain(en.configurator.estimateNote);
  });

  it("takes its copy from the dictionary, not from literals", () => {
    // A marker substituted into the dictionary has to reach the markup: this is
    // what catches a string that was hardcoded back into the component.
    const marked = {
      ...en,
      configurator: { ...en.configurator, estimateNote: "MARKER-NOTE", orderSummary: "MARKER-SUMMARY" },
    };
    const markedHtml = renderToStaticMarkup(
      <DictProvider locale="en" dict={marked}>
        <OrderPage product={product} />
      </DictProvider>,
    );
    expect(markedHtml).toContain("MARKER-NOTE");
    expect(markedHtml).toContain("MARKER-SUMMARY");
  });

  it("keeps the review panel out of the page until a file is uploaded", () => {
    expect(html).not.toContain(en.configurator.review.title);
    expect(html).not.toContain(en.configurator.stillNeeded);
    expect(html).not.toContain(en.configurator.placeOrder);
  });
});
