import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { supabaseServiceClient } from "@/lib/supabase/service";
import { secretMatches } from "@/lib/secret-compare";

function retentionDays(): number {
  const raw = Number(process.env.ARTWORK_RETENTION_DAYS);
  return Number.isFinite(raw) && raw > 0 ? raw : 90;
}

function orphanDays(): number {
  const raw = Number(process.env.ORPHAN_UPLOAD_DAYS);
  return Number.isFinite(raw) && raw > 0 ? raw : 7;
}

function authorized(req: NextRequest): boolean {
  const token = process.env.ADMIN_API_TOKEN;
  if (token && secretMatches(req.headers.get("x-admin-token"), token)) return true;
  // Vercel Cron: GET with Authorization: Bearer ${CRON_SECRET}
  const secret = process.env.CRON_SECRET;
  if (secret && secretMatches(req.headers.get("authorization"), `Bearer ${secret}`)) return true;
  return false;
}

// Vercel Cron sends GET requests.
export async function GET(req: NextRequest) {
  return POST(req);
}

// How many files one pass may touch. The sweep used to select every matching row
// in one query and delete them serially: fine at a hundred rows, a timeout and a
// half-deleted batch at ten thousand. A batch keeps one invocation short and
// bounded, and the loop drains a backlog across a few invocations instead.
const BATCH = 200;

type FileRow = { id: string; storage_key: string | null; role: string };

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Storage is not configured." }, { status: 503 });
  }

  const client = await supabaseServiceClient();
  if (!client) {
    return NextResponse.json({ error: "Storage is not configured." }, { status: 503 });
  }
  const supabase = client;

  const retentionCutoff = new Date(
    Date.now() - retentionDays() * 24 * 60 * 60 * 1000,
  ).toISOString();
  const orphanCutoff = new Date(
    Date.now() - orphanDays() * 24 * 60 * 60 * 1000,
  ).toISOString();

  // 1. Artwork of orders nobody is waiting on any more. A completed job keeps
  //    its files for the retention window; a canceled or abandoned one was
  //    never printed, so its artwork only gets the orphan window.
  const [{ data: finished }, { data: abandoned }] = await Promise.all([
    supabase
      .from("orders")
      .select("id")
      .eq("status", "ready")
      .lt("created_at", retentionCutoff),
    supabase
      .from("orders")
      .select("id")
      .in("status", ["canceled", "payment_failed", "payment_expired"])
      .lt("created_at", orphanCutoff),
  ]);

  const staleOrderIds = [
    ...new Set([...(finished ?? []), ...(abandoned ?? [])].map((o) => o.id)),
  ];

  let objectsDeleted = 0;
  let rowsDeleted = 0;
  let batches = 0;

  async function sweepRows(rows: FileRow[]) {
    for (const f of rows) {
      if (f.storage_key) {
        const { error } = await supabase.storage
          .from("artwork")
          .remove([f.storage_key]);
        if (!error) objectsDeleted += 1;
      }
      await supabase.from("order_files").delete().eq("id", f.id);
      rowsDeleted += 1;
    }
  }

  // 2. Orphaned uploads never attached to an order, and artwork of the stale
  //    orders from step 1. Each pass takes one batch, so an invocation finishes.
  for (;;) {
    const { data: orphans } = await supabase
      .from("order_files")
      .select("id, storage_key, role")
      .is("order_id", null)
      .lt("created_at", orphanCutoff)
      .limit(BATCH);

    if (!orphans?.length) break;
    await sweepRows(orphans as FileRow[]);
    batches += 1;
    if (orphans.length < BATCH) break;
  }

  // Stale-order artwork is swept a batch of orders at a time: the row selection
  // is per order, and an `in` list of ten thousand uuids is its own problem.
  for (let i = 0; i < staleOrderIds.length; i += BATCH) {
    const chunk = staleOrderIds.slice(i, i + BATCH);
    const { data: staleFiles } = await supabase
      .from("order_files")
      .select("id, storage_key, role")
      .in("order_id", chunk)
      .eq("role", "artwork");
    if (staleFiles?.length) {
      await sweepRows(staleFiles as FileRow[]);
      batches += 1;
    }
  }

  return NextResponse.json({
    artworkRetentionDays: retentionDays(),
    abandonedOrderArtworkDays: orphanDays(),
    orphanUploadDays: orphanDays(),
    batchSize: BATCH,
    batches,
    objectsDeleted,
    rowsDeleted,
  });
}
