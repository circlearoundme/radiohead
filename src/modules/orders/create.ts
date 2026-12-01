import { getProductBySlug } from "@/modules/catalog/repo";
import { calculatePrice, type Turnaround } from "@/modules/pricing/engine";
import { z } from "zod";

export const createOrderSchema = z.object({
  slug: z.string(),
  size: z.string(),
  options: z.record(z.string(), z.string()),
  quantity: z.number().int().min(1).max(10000),
  turnaround: z.enum(["standard", "express"]),
  file: z.object({
    name: z.string(),
    pageCount: z.number().int().min(1).optional(),
    widthMm: z.number().optional(),
    heightMm: z.number().optional(),
  }),
  storageKey: z.string().optional().nullable(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export async function quoteOrder(input: CreateOrderInput) {
  const product = await getProductBySlug(input.slug);
  if (!product) throw new Error("Unknown product");

  const size = product.sizes.find((s) => s.value === input.size);
  if (!size) throw new Error("Unknown size");

  const options = product.optionGroups.map((g) => {
    const value = input.options[g.name];
    const option = g.options.find((o) => o.value === value);
    if (!option) throw new Error(`Unknown ${g.name}`);
    return { name: g.name, value: option.label, priceModifierCents: option.priceModifierCents };
  });

  const price = calculatePrice(
    { slug: product.slug, basePriceCents: product.basePriceCents, tiers: product.tiers },
    [{ name: "size", value: size.label, priceModifierCents: size.priceModifierCents }, ...options],
    input.quantity,
    input.turnaround as Turnaround,
  );

  return {
    product,
    price,
    specs: {
      size: size.label,
      options: Object.fromEntries(options.map((o) => [o.name, o.value])),
      turnaround: input.turnaround,
      file: input.file,
    },
  };
}
