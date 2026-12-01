import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createOrderSchema, quoteOrder } from "@/modules/orders/create";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid order.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const { product, price, specs } = await quoteOrder(parsed.data);
    const id = randomUUID();

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (url && key) {
      const { createClient } = await import("@supabase/supabase-js");
      const supabase = createClient(url, key);
      const [{ error: orderError }, itemRes] = await Promise.all([
        supabase.from("orders").insert({
        id,
        status: "received",
        payment_status: "pending",
        total_cents: price.totalCents,
        }),
        supabase.from("order_items").insert({
          order_id: id,
          product_id: product.slug,
          quantity: price.quantity,
          specs,
          price_breakdown: price,
          unit_price_cents: price.unitPriceCents,
          line_total_cents: price.totalCents,
        }).select("id"),
      ]);
      if (orderError) throw orderError;
      if (parsed.data.storageKey && itemRes.data?.[0]) {
        await supabase.from("order_files").insert({
          order_item_id: itemRes.data[0].id,
          storage_key: parsed.data.storageKey,
          original_filename: parsed.data.file.name,
          page_count: parsed.data.file.pageCount,
          page_size: parsed.data.file.widthMm
            ? `${parsed.data.file.widthMm} x ${parsed.data.file.heightMm} mm`
            : null,
        });
      }
      await supabase.from("order_events").insert({
        order_id: id,
        status: "received",
        note: "Order placed",
      });
    }

    return NextResponse.json({
      id,
      status: "received",
      totalCents: price.totalCents,
      persisted: Boolean(url && key),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not create order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
