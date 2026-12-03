import { NextResponse } from "next/server";
import { z } from "zod";
import { getProductBySlug } from "@/modules/catalog/repo";
import { quoteProduct } from "@/modules/pricing/quote";
import { clientKeyFromRequest, rateLimit } from "@/lib/rate-limit";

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
  const { allowed } = await rateLimit(
    `price:${clientKeyFromRequest(req)}`,
    30,
    60_000,
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many price requests. Try again shortly." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = priceRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const product = await getProductBySlug(parsed.data.product_id);
  if (!product) {
    return NextResponse.json({ error: "Unknown product." }, { status: 404 });
  }

  try {
    const quote = quoteProduct(product, {
      quantity: parsed.data.qty,
      size: parsed.data.size,
      options: parsed.data.options,
      customSize: parsed.data.customSize ?? null,
      turnaround: parsed.data.turnaround,
      delivery: parsed.data.delivery,
    });
    const { vatRate, vatFromGross } = await import("@/modules/pricing/tax");
    const vat = vatFromGross(quote.totalCents);
    return NextResponse.json({
      vatRate: vatRate(),
      netCents: vat.netCents,
      vatCents: vat.vatCents,
      product_id: product.slug,
      qty: parsed.data.qty,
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
