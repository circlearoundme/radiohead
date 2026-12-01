import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

const proofSchema = z.object({
  storageKey: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9._%-]{1,150}$/),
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

function authorized(req: NextRequest): boolean {
  const token = process.env.ADMIN_API_TOKEN;
  if (!token) return false;
  return req.headers.get("x-admin-token") === token;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!authorized(req)) {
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
    return NextResponse.json(
      { error: "Invalid proof payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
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
  if (order.status !== "paid_on_hold") {
    return NextResponse.json(
      { error: `Cannot send a proof while the order is ${order.status}.` },
      { status: 400 },
    );
  }

  await supabase.from("order_files").insert({
    order_id: id,
    storage_key: parsed.data.storageKey,
    original_filename: parsed.data.filename,
    filename: parsed.data.filename,
    role: "proof",
  });

  const updates: Record<string, unknown> = {
    status: "proof_sent",
    proof_sent_at: new Date().toISOString(),
  };
  if (parsed.data.requotedTotalCents) {
    updates.total_cents = parsed.data.requotedTotalCents;
  }

  await supabase.from("orders").update(updates).eq("id", id);
  await supabase.from("order_events").insert({
    order_id: id,
    status: "proof_sent",
    note: parsed.data.requotedTotalCents
      ? `Proof uploaded; re-quoted to ${(parsed.data.requotedTotalCents / 100).toFixed(2)} EUR.`
      : "Proof uploaded.",
  });

  return NextResponse.json({ ok: true });
}
