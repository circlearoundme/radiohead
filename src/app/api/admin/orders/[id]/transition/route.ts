import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { canTransition, type OrderStatus } from "@/modules/orders/status";
import { currentAdminId } from "@/modules/admin/actor";
import { approveAndCapture } from "@/modules/orders/approve";

const transitionSchema = z.object({
  to: z.enum([
    "awaiting_payment",
    "paid_on_hold",
    "proof_sent",
    "proof_approved",
    "received",
    "prepress_check",
    "proof_approval",
    "printing",
    "ready",
    "canceled",
  ]),
  reason: z.string().min(3).max(500).optional(),
});

async function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isSignedInAdmin())) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const { id } = await params;
  const parsed = transitionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid transition." }, { status: 400 });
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
    .select("id, status")
    .eq("id", id)
    .maybeSingle();
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (!canTransition(order.status as OrderStatus, parsed.data.to)) {
    return NextResponse.json(
      { error: `Cannot move from ${order.status} to ${parsed.data.to}.` },
      { status: 400 },
    );
  }

  const actor = await currentAdminId();

  // proof_approved means "paid and cleared for production" everywhere else in
  // the codebase (approveProof, the auto-approve cron, the capture route) --
  // so it must capture here too. This route used to write the status only,
  // leaving the authorization uncaptured for good, because the capture path
  // then refused an order that was no longer proof_sent.
  if (parsed.data.to === "proof_approved") {
    const result = await approveAndCapture(id, { actor, manualByStaff: true });
    if (!result.ok) {
      console.error("approveAndCapture failed", result.error);
      return NextResponse.json(
        { error: "The payment could not be captured, so the order was not approved." },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  }

  await supabase
    .from("orders")
    .update({ status: parsed.data.to })
    .eq("id", id);
  await supabase.from("order_events").insert({
    order_id: id,
    status: parsed.data.to,
    actor,
    note:
      parsed.data.to === "canceled"
        ? `Canceled by staff${parsed.data.reason ? `: ${parsed.data.reason}` : ""}`
        : `Status set to ${parsed.data.to} by staff.`,
  });

  return NextResponse.json({ ok: true });
}
