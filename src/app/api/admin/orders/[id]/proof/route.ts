import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  buyerEmail,
  sendTransactionalEmail,
} from "@/modules/emails/send";
import { ProofEmail } from "@/modules/emails/templates/proof-email";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { siteUrl } from "@/lib/site-url";
import { readValidatedBody } from "@/lib/api-body";
import { createWriteTracker } from "@/lib/db-write";
import { supabaseServiceClient as serviceClient } from "@/lib/supabase/service";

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
    // The same shape `POST /api/orders/files` enforced when the object was
    // registered. The two disagreed: this one allowed `%`, which `safeFileName`
    // strips, so a key no uploader can produce was accepted here.
    .regex(/^[A-Za-z0-9-]{1,60}\/[A-Za-z0-9-]{1,60}\/[A-Za-z0-9._-]{1,150}$/),
  filename: z.string().min(1).max(255),
  requotedTotalCents: z.number().int().min(1).optional(),
});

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
  const body = await readValidatedBody(req, proofSchema, "Invalid proof payload.");
  if (!body.ok) return body.response;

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
  const segments = body.data.storageKey.split("/");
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
    storage_key: body.data.storageKey,
    original_filename: body.data.filename,
    filename: body.data.filename,
    role: "proof",
  });
  if (fileError) {
    // 0028: one row per stored object. A 23505 is a retry of this very request
    // (the row was written, the order update below was not), so it has to be
    // allowed to continue -- answering 409 here made the 503 below a dead end
    // for that file, and the remedy it printed could not work. A key that
    // belongs to another order or another role is still a conflict.
    if (fileError.code === "23505") {
      const { data: existing } = await supabase
        .from("order_files")
        .select("order_id, role")
        .eq("storage_key", body.data.storageKey)
        .maybeSingle<{ order_id: string | null; role: string | null }>();
      const ours = existing?.order_id === id && existing?.role === "proof";
      if (!ours) {
        return NextResponse.json(
          { error: "This file is already registered for an order." },
          { status: 409 },
        );
      }
    } else {
      console.error("proof: could not record the file", fileError);
      return NextResponse.json(
        { error: "Could not record the proof file." },
        { status: 500 },
      );
    }
  }

  const updates: Record<string, unknown> = {
    status: "proof_sent",
    proof_sent_at: new Date().toISOString(),
  };
  if (body.data.requotedTotalCents) {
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
      body.data.requotedTotalCents > payment.amount_cents
    ) {
      return NextResponse.json(
        {
          error: `This re-quote (${(
            body.data.requotedTotalCents / 100
          ).toFixed(2)} EUR) exceeds the authorized ${(
            payment.amount_cents / 100
          ).toFixed(2)} EUR and cannot be captured. Send the proof at the original price or contact the customer.`,
        },
        { status: 400 },
      );
    }
    updates.total_cents = body.data.requotedTotalCents;
  }

  // The buyer's email says "your proof is ready", so the state change behind it
  // has to have landed first. PostgREST reports a failed write in the result
  // rather than throwing, so both writes go through the tracker and a failure
  // answers 503 instead of mailing a link to an order that never left
  // `paid_on_hold`.
  const db = createWriteTracker((label, error) =>
    console.error(`proof (${id}): ${label} failed`, error),
  );
  await db.write("orders.proof_sent", supabase.from("orders").update(updates).eq("id", id));
  if (body.data.requotedTotalCents) {
    // The order now costs what the proof says, so its line has to say it too:
    // the admin order page, the stats page and the invoice all read
    // `order_items.line_total_cents` and would otherwise quote the old price
    // beside the new total. `payments.amount_cents` is deliberately left alone --
    // it records what was *authorized* at Stripe, and the capture takes the
    // smaller of the two (`captureAmountCents`).
    await db.write(
      "order_items.requote",
      supabase
        .from("order_items")
        .update({ line_total_cents: body.data.requotedTotalCents })
        .eq("order_id", id),
    );
  }
  await db.write(
    "order_events.proof_sent",
    supabase.from("order_events").insert({
      order_id: id,
      status: "proof_sent",
      actor: admin.id,
      note: body.data.requotedTotalCents
        ? `Proof uploaded; re-quoted to ${(body.data.requotedTotalCents / 100).toFixed(2)} EUR.`
        : "Proof uploaded.",
    }),
  );
  if (db.failed) {
    return NextResponse.json(
      { error: "The proof was stored but the order was not updated. Try again.", failed: db.failures },
      { status: 503 },
    );
  }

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
