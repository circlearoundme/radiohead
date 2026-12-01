import { getProductBySlug } from "@/modules/catalog/repo";
import { calculatePrice, type Turnaround } from "@/modules/pricing/engine";
import { z } from "zod";

export const createOrderSchema = z.object({
  slug: z.string().min(1).max(100),
  size: z.string().min(1).max(100),
  options: z.record(z.string().min(1).max(100), z.string().min(1).max(100)),
  quantity: z.number().int().min(1),
  turnaround: z.enum(["standard", "express"]),
  file: z.object({
    name: z.string().min(1).max(255),
    pageCount: z.number().int().min(1).optional(),
    widthMm: z.number().optional(),
    heightMm: z.number().optional(),
  }),
  storageKey: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9._%-]{1,150}$/)
    .nullable()
    .optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export async function quoteOrder(input: CreateOrderInput) {
  const product = await getProductBySlug(input.slug);
  if (!product) throw new Error("Unknown product");
  if (input.quantity > product.maxQuantity) {
    throw new Error(`Maximum quantity for ${product.name} is ${product.maxQuantity}`);
  }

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
