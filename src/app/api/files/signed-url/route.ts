import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readValidatedBody } from "@/lib/api-body";
import { supabaseServiceClient as serviceClient } from "@/lib/supabase/service";

// 2 segments (legacy keys) or 3 (prefix/uuid/name since the storage
// ownership hardening): <guest|uid>/<uuid>/<name>
const signedUrlSchema = z.object({
  storageKey: z
    .string()
    .max(400)
    .regex(/^[A-Za-z0-9-]{1,60}(\/[A-Za-z0-9._-]{1,150}){1,2}$/),
});

type FileRow = {
  order_id: string | null;
  role: string;
  created_by: string | null;
  orders?: { buyer_id: string | null }[] | { buyer_id: string | null } | null;
};

async function fileRow(storageKey: string): Promise<FileRow | null> {
  const supabase = await serviceClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("order_files")
    .select("order_id, role, created_by, orders(buyer_id)")
    .eq("storage_key", storageKey)
    .maybeSingle();
  return (data as FileRow | null) ?? null;
}

function buyerIdOf(row: FileRow): string | null {
  const buyers = row.orders;
  const first = Array.isArray(buyers) ? buyers[0] : buyers;
  return first?.buyer_id ?? null;
}

// Preview rules, in order:
//  - a registered upload belongs to its registrant until an order claims it;
//  - once claimed, only that order's buyer (and staff) may read it;
//  - anonymous guest uploads stay previewable by whoever holds the key, which
//    is the only capability a guest has before checkout.
function mayRead(row: FileRow, userId: string | null): boolean {
  if (row.order_id) return Boolean(userId) && buyerIdOf(row) === userId;
  return row.created_by === userId && userId !== null;
}

function guestMayPreview(row: FileRow): boolean {
  return !row.order_id && row.created_by === null;
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(
    req,
    "signed",
    40,
    "Too many preview requests. Try again shortly.",
  );
  if (limited) return limited;

  const body = await readValidatedBody(req, signedUrlSchema, "Invalid storage key.");
  if (!body.ok) return body.response;

  const supabase = await serviceClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Storage is not configured." },
      { status: 503 },
    );
  }

  const { getSupabaseServerClient } = await import("@/lib/supabase/server");
  const userClient = await getSupabaseServerClient();
  const {
    data: { user },
  } = userClient ? await userClient.auth.getUser() : { data: { user: null } };

  const isAdmin = user ? await isSignedInAdmin() : false;
  const row = await fileRow(body.data.storageKey);
  const allowedToRead =
    isAdmin || Boolean(row && (user ? mayRead(row, user.id) : guestMayPreview(row)));

  if (!allowedToRead) {
    return NextResponse.json(
      { error: "Not authorized for this file." },
      { status: 403 },
    );
  }

  const { data, error } = await supabase.storage
    .from("artwork")
    .createSignedUrl(body.data.storageKey, 60);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: "Could not create a signed URL." },
      { status: 404 },
    );
  }

  return NextResponse.json(
    { url: data.signedUrl },
    { headers: { "Cache-Control": "no-store" } },
  );
}
