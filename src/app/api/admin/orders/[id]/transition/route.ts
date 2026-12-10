import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSignedInAdmin } from "@/modules/auth/admin";
import {
  STAFF_SETTABLE_STATUSES,
  canTransition,
  type OrderStatus,
} from "@/modules/orders/status";
import { approveAndCapture } from "@/modules/orders/approve";
import { releasePaymentOnCancel } from "@/modules/orders/payment-release";
import { supabaseServiceClient as serviceClient } from "@/lib/supabase/service";
import { readValidatedBody } from "@/lib/api-body";
import { createWriteTracker } from "@/lib/db-write";

// The list comes from the status module rather than being written out again:
// this enum was the third copy of the status vocabulary, and it had already
// drifted from the other two.
const transitionSchema = z.object({
  to: z.enum(STAFF_SETTABLE_STATUSES as [OrderStatus, ...OrderStatus[]]),
  reason: z.string().min(3).max(500).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await isSignedInAdmin(true);
  if (!admin) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const { id } = await params;
  const body = await readValidatedBody(req, transitionSchema, "Invalid transition.");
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
    .select("id, status")
    .eq("id", id)
    .maybeSingle();
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (!canTransition(order.status as OrderStatus, body.data.to)) {
    return NextResponse.json(
      { error: `Cannot move from ${order.status} to ${body.data.to}.` },
      { status: 400 },
    );
  }

  // proof_approved means "paid and cleared for production" everywhere else in
  // the codebase (approveProof, the auto-approve cron, the capture route) --
  // so it must capture here too. This route used to write the status only,
  // leaving the authorization uncaptured for good, because the capture path
  // then refused an order that was no longer proof_sent.
  if (body.data.to === "proof_approved") {
    const result = await approveAndCapture(id, { actor: admin.id, manualByStaff: true });
    if (!result.ok) {
      console.error("approveAndCapture failed", result.error);
      return NextResponse.json(
        { error: "The payment could not be captured, so the order was not approved." },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  }

  // A status change is the whole point of this route, so the answer has to be
  // the write's answer. Both used to be discarded and the handler replied
  // `{ ok: true }` regardless: an operator set "printing", the update failed, and
  // the desk believed the job had moved.
  const db = createWriteTracker((label, error) =>
    console.error(`transition (${id}): ${label} failed`, error),
  );
  await db.write(
    "orders.status",
    supabase.from("orders").update({ status: body.data.to }).eq("id", id),
  );
  await db.write(
    "order_events.status",
    supabase.from("order_events").insert({
      order_id: id,
      status: body.data.to,
      actor: admin.id,
      note:
        body.data.to === "canceled"
          ? `Canceled by staff${body.data.reason ? `: ${body.data.reason}` : ""}`
          : `Status set to ${body.data.to} by staff.`,
    }),
  );
  if (db.failed) {
    return NextResponse.json(
      { error: "The status change did not land. Try again.", failed: db.failures },
      { status: 503 },
    );
  }

  // Cancelling a paid-on-hold order has to do something about the card hold:
  // the authorization used to sit there until Stripe expired it, and the order
  // then looked like nothing had ever been charged.
  if (body.data.to === "canceled") {
    const release = await releasePaymentOnCancel(id, admin.id);
    // `db` is not a quiet outcome: the hold is gone at Stripe while the row here
    // still says "authorized", and only a person can reconcile that.
    if (release.reason === "needs-manual-refund" || release.reason === "db") {
      return NextResponse.json({
        ok: true,
        warning: release.detail ?? "The payment needs a manual refund.",
      });
    }
  }

  return NextResponse.json({ ok: true });
}
