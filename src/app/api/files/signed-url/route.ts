import { NextResponse } from "next/server";
import { z } from "zod";
import { isSignedInAdmin } from "@/modules/auth/admin";

// 2 segments (legacy keys) or 3 (prefix/uuid/name since the storage
// ownership hardening): <guest|uid>/<uuid>/<name>
const signedUrlSchema = z.object({
  storageKey: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,60}(\/[A-Za-z0-9._%-]{1,150}){1,2}$/),
});

async function callerOwnsFile(userId: string, storageKey: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);
  const { data } = await supabase
    .from("order_files")
    .select("order_id, role, created_by, orders(buyer_id)")
    .eq("storage_key", storageKey)
    .maybeSingle();
  const row = data as
    | {
        order_id: string | null;
        role: string;
        created_by: string | null;
        orders?: { buyer_id: string | null }[];
      }
    | null;
  if (!row) return false;

  // Pre-order uploads have no order yet: the registrant (created_by) may
  // preview their own file, and guest-registered files (created_by null,
  // uploaded under the guest/ prefix) stay previewable by whoever holds the
  // unguessable storage key until the order claims them.
  if (!row.order_id) {
    return row.created_by === userId || row.created_by === null;
  }

  const buyers = (row.orders as unknown as { buyer_id: string | null }[] | null) ?? null;
  const buyerId = Array.isArray(buyers) ? buyers[0]?.buyer_id : null;
  return buyerId === userId;
}

async function guestMayPreview(storageKey: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);
  const { data } = await supabase
    .from("order_files")
    .select("order_id, created_by")
    .eq("storage_key", storageKey)
    .maybeSingle();
  const row = data as { order_id: string | null; created_by: string | null } | null;
  return Boolean(row && !row.order_id && row.created_by === null);
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = signedUrlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid storage key." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { error: "Storage is not configured." },
      { status: 503 },
    );
  }

  const { getSupabaseServerClient } = await import("@/lib/supabase/server");
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Storage is not configured." },
      { status: 503 },
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAdmin = user ? await isSignedInAdmin() : false;
  const owns = user
    ? await callerOwnsFile(user.id, parsed.data.storageKey)
    : await guestMayPreview(parsed.data.storageKey);

  if (!isAdmin && !owns) {
    return NextResponse.json(
      { error: "Not authorized for this file." },
      { status: 403 },
    );
  }

  const { createClient } = await import("@supabase/supabase-js");
  const serviceClient = createClient(url, key);
  const { data, error } = await serviceClient.storage
    .from("artwork")
    .createSignedUrl(parsed.data.storageKey, 300);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: "Could not create a signed URL." },
      { status: 404 },
    );
  }

  return NextResponse.json({ url: data.signedUrl });
}
