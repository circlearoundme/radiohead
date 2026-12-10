import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { ProofEmail } from "@/modules/emails/templates/proof-email";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { siteUrl } from "@/lib/site-url";

async function orderProductName(orderId: string): Promise<string | null> {
  const supabase = await serviceClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("order_items")
    .select("products(name)")
    .eq("order_id", orderId)
    .limit(1)
    .maybeSingle();
  return (
    (data?.products as unknown as { name: string } | null)?.name ?? null
  );
}

// 2 segments (legacy: <uuid>/<name>) or 3 (uid-prefixed: <uid>/<uuid>/<name>)
const proofSchema = z.object({
  storageKey: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,60}(\/[A-Za-z0-9._%-]{1,150}){1,2}$/),
  filename: z.string().min(1).max(255),
  requotedTotalCents: z.number().int().min(1).optional(),
});

async function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key);
}

// A signed-in admin or staff session only: the previous static `x-admin-token`
// path let one shared secret upload proofs (and email buyers) for any order,
// with no account behind it and no attribution in order_events.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await isSignedInAdmin(true);
  if (!admin) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = proofSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid proof payload." }, { status: 400 });
  }

  const supabase = await serviceClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, buyer_id, access_token")
    .eq("id", id)
    .maybeSingle();
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.status !== "paid_on_hold") {
    return NextResponse.json(
      { error: `Cannot send a proof while the order is ${order.status}.` },
      { status: 400 },
    );
  }

  // S4: the route used to accept any key that matched the shape, so a mistyped
  // or copied key became a proof row pointing at nothing (the buyer's email then
  // linked to a 404) or at another order's artwork. Ask storage whether the
  // object is really there before the row claims it is.
  const segments = parsed.data.storageKey.split("/");
  const objectName = segments.pop() ?? "";
  const folder = segments.join("/");
  const { data: listed, error: listError } = await supabase.storage
    .from("artwork")
    .list(folder, { search: objectName, limit: 1 });
  if (listError || !listed?.some((entry) => entry.name === objectName)) {
    return NextResponse.json(
      { error: "That file is not in the artwork bucket." },
      { status: 400 },
    );
  }

  const { error: fileError } = await supabase.from("order_files").insert({
    order_id: id,
    storage_key: parsed.data.storageKey,
    original_filename: parsed.data.filename,
    filename: parsed.data.filename,
    role: "proof",
  });
  if (fileError) {
    // 0028: one row per stored object. A second proof row for the same key means
    // the request is confused, not that the proof went out; anything else is a
    // write that did not land, and the caller must not be told it did.
    if (fileError.code === "23505") {
      return NextResponse.json(
        { error: "This file is already registered for an order." },
        { status: 409 },
      );
    }
    console.error("proof: could not record the file", fileError);
    return NextResponse.json(
      { error: "Could not record the proof file." },
      { status: 500 },
    );
  }

  const updates: Record<string, unknown> = {
    status: "proof_sent",
    proof_sent_at: new Date().toISOString(),
  };
  if (parsed.data.requotedTotalCents) {
    // M3 (option A): Stripe cannot capture more than was authorized, so an
    // upward re-quote would be silently under-collected. Block it -- if the
    // job genuinely costs more, that is a customer conversation, not a
    // silent charge. Downward re-quotes capture the lower amount and the
    // hold on the rest is released automatically.
    const { data: payment } = await supabase
      .from("payments")
      .select("amount_cents")
      .eq("order_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (
      payment?.amount_cents &&
      parsed.data.requotedTotalCents > payment.amount_cents
    ) {
      return NextResponse.json(
        {
          error: `This re-quote (${(
            parsed.data.requotedTotalCents / 100
          ).toFixed(2)} EUR) exceeds the authorized ${(
            payment.amount_cents / 100
          ).toFixed(2)} EUR and cannot be captured. Send the proof at the original price or contact the customer.`,
        },
        { status: 400 },
      );
    }
    updates.total_cents = parsed.data.requotedTotalCents;
  }

  await supabase.from("orders").update(updates).eq("id", id);
  await supabase.from("order_events").insert({
    order_id: id,
    status: "proof_sent",
    actor: admin.id,
    note: parsed.data.requotedTotalCents
      ? `Proof uploaded; re-quoted to ${(parsed.data.requotedTotalCents / 100).toFixed(2)} EUR.`
      : "Proof uploaded.",
  });

  const email = await buyerEmail(id);
  if (email) {
    await sendTransactionalEmail({
      to: email,
      subject: `Proof ready for order ${id.slice(0, 8)}`,
      react: ProofEmail({
        orderId: id,
        productName: (await orderProductName(id)) ?? "your order",
        // H4: guests cannot pass the /account login wall; point them at the
        // public order page where the approve action is also rendered.
        approveUrl: order.buyer_id
          ? `${siteUrl()}/account/orders/${id}`
          : `${siteUrl()}/orders/${id}?t=${order.access_token}`,
      }),
    });
  }

  return NextResponse.json({ ok: true });
}
