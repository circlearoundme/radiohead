import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function retentionDays(): number {
  const raw = Number(process.env.ARTWORK_RETENTION_DAYS);
  return Number.isFinite(raw) && raw > 0 ? raw : 90;
}

function orphanDays(): number {
  const raw = Number(process.env.ORPHAN_UPLOAD_DAYS);
  return Number.isFinite(raw) && raw > 0 ? raw : 7;
}

import { secretMatches } from "@/lib/secret-compare";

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

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Storage is not configured." }, { status: 503 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);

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

  // 2. Orphaned uploads never attached to an order.
  const { data: orphans } = await supabase
    .from("order_files")
    .select("id, storage_key, role, created_at")
    .is("order_id", null)
    .lt("created_at", orphanCutoff);

  const staleFiles =
    staleOrderIds.length > 0
      ? (
          await supabase
            .from("order_files")
            .select("id, storage_key, role")
            .in("order_id", staleOrderIds)
            .eq("role", "artwork")
        ).data ?? []
      : [];

  const all = [...(orphans ?? []), ...staleFiles];
  let objectsDeleted = 0;
  let rowsDeleted = 0;

  for (const f of all) {
    if (f.storage_key) {
      const { error } = await supabase.storage
        .from("artwork")
        .remove([f.storage_key]);
      if (!error) objectsDeleted += 1;
    }
    await supabase.from("order_files").delete().eq("id", f.id);
    rowsDeleted += 1;
  }

  return NextResponse.json({
    artworkRetentionDays: retentionDays(),
    abandonedOrderArtworkDays: orphanDays(),
    orphanUploadDays: orphanDays(),
    objectsDeleted,
    rowsDeleted,
  });
}
