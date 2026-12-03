import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { getSupabaseRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const fileMetaSchema = z.object({
  storageKey: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,60}\/[A-Za-z0-9-]{1,60}\/[A-Za-z0-9._%-]{1,150}$/),
  filename: z.string().min(1).max(255),
  sizeBytes: z.number().int().min(1),
  contentType: z.string().min(1).max(100),
  orderId: z.string().uuid().nullable().optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = fileMetaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid file metadata.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const id = randomUUID();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  let callerId: string | null = null;
  if (isSupabaseConfigured()) {
    const { supabase } = getSupabaseRouteClient(req);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    callerId = user?.id ?? null;
  }

  const prefix = callerId ?? "guest";
  if (!parsed.data.storageKey.startsWith(`${prefix}/`)) {
    return NextResponse.json(
      { error: "The upload path does not belong to you." },
      { status: 403 },
    );
  }

  if (url && key) {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, key);
    const { error } = await supabase.from("order_files").insert({
      id,
      storage_key: parsed.data.storageKey,
      original_filename: parsed.data.filename,
      filename: parsed.data.filename,
      size_bytes: parsed.data.sizeBytes,
      content_type: parsed.data.contentType,
      order_id: parsed.data.orderId ?? null,
      created_by: callerId,
      validation: {
        sizeBytes: parsed.data.sizeBytes,
        contentType: parsed.data.contentType,
      },
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    id,
    persisted: Boolean(url && key),
  });
}
