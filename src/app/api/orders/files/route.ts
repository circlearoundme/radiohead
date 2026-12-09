import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { getSupabaseRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  hasAcceptedExtension,
  maxFileSizeMb,
  safeFileName,
} from "@/modules/files/limits";
import { clientKeyFromRequest, rateLimit } from "@/lib/rate-limit";

// The row is deliberately never attached to an order here: an order id coming
// from the browser cannot be authorized against a buyer or an access token, so
// attaching it was a promise nobody could keep. `place_order` claims files by
// id and validates ownership (migration 0017).
const fileMetaSchema = z.object({
  storageKey: z
    .string()
    .max(400)
    .regex(/^[A-Za-z0-9-]{1,60}\/[A-Za-z0-9-]{1,60}\/[A-Za-z0-9._-]{1,150}$/),
  filename: z.string().min(1).max(255),
  sizeBytes: z.number().int().min(1),
  contentType: z
    .string()
    .max(100)
    .regex(/^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/i),
});

export async function POST(req: NextRequest) {
  const { allowed } = await rateLimit(
    `files:${clientKeyFromRequest(req)}`,
    30,
    60_000,
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many uploads. Try again shortly." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = fileMetaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid file metadata." }, { status: 400 });
  }

  const { storageKey, filename, sizeBytes, contentType } = parsed.data;

  if (!hasAcceptedExtension(filename)) {
    return NextResponse.json({ error: "Unsupported file type." }, { status: 400 });
  }
  if (sizeBytes > maxFileSizeMb() * 1024 * 1024) {
    return NextResponse.json(
      { error: `Maximum size is ${maxFileSizeMb()} MB.` },
      { status: 400 },
    );
  }
  if (storageKey.split("/").pop() !== safeFileName(filename)) {
    return NextResponse.json(
      { error: "The storage key does not match the filename." },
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
  if (!storageKey.startsWith(`${prefix}/`)) {
    return NextResponse.json(
      { error: "The upload path does not belong to you." },
      { status: 403 },
    );
  }

  if (callerId) {
    const perUser = await rateLimit(`files:${callerId}`, 30, 60_000);
    if (!perUser.allowed) {
      return NextResponse.json(
        { error: "Too many uploads. Try again shortly." },
        { status: 429 },
      );
    }
  }

  if (url && key) {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, key);
    const { error } = await supabase.from("order_files").insert({
      id,
      storage_key: storageKey,
      original_filename: filename,
      filename,
      size_bytes: sizeBytes,
      content_type: contentType,
      order_id: null,
      created_by: callerId,
      validation: {
        sizeBytes,
        contentType,
      },
    });
    if (error) {
      return NextResponse.json(
        { error: "Could not register the file." },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({
    id,
    persisted: Boolean(url && key),
  });
}
