import { NextResponse } from "next/server";
import { z } from "zod";
import { getProductBySlug } from "@/modules/catalog/repo";
import { quoteForOrder } from "@/modules/pricing/quote-order";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readValidatedBody } from "@/lib/api-body";

const priceRequestSchema = z.object({
  product_id: z.string().min(1).max(100),
  size: z.string().min(1).max(100).optional(),
  qty: z.number().int().min(1).max(100000),
  options: z.record(z.string().min(1).max(100), z.string().min(1).max(100)),
  customSize: z
    .object({
      widthMm: z.number().min(1).max(10000),
      heightMm: z.number().min(1).max(10000),
    })
    .nullable()
    .optional(),
  turnaround: z.enum(["standard", "express"]).optional(),
  delivery: z.enum(["pickup", "courier"]).optional(),
});

export async function POST(req: Request) {
  const limited = await enforceRateLimit(
    req,
    "price",
    30,
    "Too many price requests. Try again shortly.",
  );
  if (limited) return limited;

  const body = await readValidatedBody(req, priceRequestSchema, "Invalid request.");
  if (!body.ok) return body.response;

  const product = await getProductBySlug(body.data.product_id);
  if (!product) {
    return NextResponse.json({ error: "Unknown product." }, { status: 404 });
  }

  try {
    const quote = await quoteForOrder(product, {
      quantity: body.data.qty,
      size: body.data.size,
      options: body.data.options,
      customSize: body.data.customSize ?? null,
      turnaround: body.data.turnaround,
      delivery: body.data.delivery,
    });
    const { vatRate, vatFromGross } = await import("@/modules/pricing/tax");
    const vat = vatFromGross(quote.totalCents);
    return NextResponse.json({
      vatRate: vatRate(),
      netCents: vat.netCents,
      vatCents: vat.vatCents,
      product_id: product.slug,
      qty: body.data.qty,
      ...quote,
      currency: "EUR",
    });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "Could not compute a price for this configuration.",
      },
      { status: 400 },
    );
  }
}
