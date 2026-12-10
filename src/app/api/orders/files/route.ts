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
import { enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { readValidatedBody } from "@/lib/api-body";
import { supabaseServiceClient } from "@/lib/supabase/service";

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
  const limited = await enforceRateLimit(
    req,
    "files",
    30,
    "Too many uploads. Try again shortly.",
  );
  if (limited) return limited;

  const body = await readValidatedBody(req, fileMetaSchema, "Invalid file metadata.");
  if (!body.ok) return body.response;

  const { storageKey, filename, sizeBytes, contentType } = body.data;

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
  const service = await supabaseServiceClient();

  // The size and type above are the browser's claim. The object itself is the
  // authority, and the row is what the admin job sheet and the size ceiling
  // read, so ask storage before writing them down. A missing entry is not a
  // rejection: the tus upload can still be settling, and an unregistered
  // object is removed by the cleanup cron.
  let verifiedSize = sizeBytes;
  let verifiedType = contentType;
  if (service) {
    const segments = storageKey.split("/");
    const objectName = segments.pop() ?? "";
    const folder = segments.join("/");
    const { data: listed } = await service.storage
      .from("artwork")
      .list(folder, { search: objectName, limit: 1 });
    const entry = listed?.find((e) => e.name === objectName);
    const size = entry?.metadata?.size;
    const mimetype = entry?.metadata?.mimetype;
    if (typeof size === "number" && size !== sizeBytes) {
      if (size > maxFileSizeMb() * 1024 * 1024) {
        return NextResponse.json(
          { error: `Maximum size is ${maxFileSizeMb()} MB.` },
          { status: 400 },
        );
      }
      verifiedSize = size;
    }
    if (typeof mimetype === "string" && mimetype) verifiedType = mimetype;
  }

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

  if (service) {
    const { error } = await service.from("order_files").insert({
      id,
      storage_key: storageKey,
      original_filename: filename,
      filename,
      size_bytes: verifiedSize,
      content_type: verifiedType,
      order_id: null,
      created_by: callerId,
      validation: {
        sizeBytes: verifiedSize,
        contentType: verifiedType,
        declaredSizeBytes: sizeBytes,
        declaredContentType: contentType,
      },
    });
    if (error) {
      // 0028 made storage_key unique. Registering the same object twice used to
      // succeed and leave two rows, which made the admin job sheet ambiguous and
      // gave place_order's claim check two answers. A repeat from the same
      // uploader is now the same registration, not an error; a repeat from
      // somebody else is a conflict.
      if (error.code === "23505") {
        const { data: existing } = await service
          .from("order_files")
          .select("id, created_by, order_id")
          .eq("storage_key", storageKey)
          .maybeSingle();
        if (existing && existing.order_id === null && existing.created_by === callerId) {
          return NextResponse.json({ id: existing.id, persisted: true });
        }
        return NextResponse.json(
          { error: "That upload is already registered." },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { error: "Could not register the file." },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({
    id,
    persisted: Boolean(service),
  });
}
