import type { Product } from "@/modules/catalog/products";
import { applyMinOrder, getSettings } from "@/modules/settings/repo";
import { quoteProduct, type Quote, type QuoteInput } from "./quote";

// One server-side pricing path. `/api/price` (what the configurator shows) and
// `placeOrder` (what the card is charged) each used to call `quoteProduct` and
// then apply the shop's minimum order value on their own: the same arithmetic in
// two places, with the floor applied in one of them. Whichever copy drifted, the
// customer saw one number and paid another.
//
// The floor is applied here, so the preview is the charge. `quoteProduct` throws
// on an invalid configuration, and that is left to the caller: the route turns it
// into a 400 with the message, `placeOrder` into a refused order.
export async function quoteForOrder(
  product: Product,
  input: QuoteInput,
): Promise<Quote> {
  const quote = quoteProduct(product, input);
  const { minOrderCents } = await getSettings();
  if (quote.totalCents >= minOrderCents) return quote;
  return { ...quote, totalCents: applyMinOrder(minOrderCents, quote.totalCents) };
}
