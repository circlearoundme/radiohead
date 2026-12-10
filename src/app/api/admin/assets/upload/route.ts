import { NextResponse, type NextRequest } from "next/server";
import { isSignedInAdmin } from "@/modules/auth/admin";

// Admin-guarded PDF upload into the public `assets` bucket (service role).
export async function POST(req: NextRequest) {
  if (!(await isSignedInAdmin())) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  }

  // A truncated or malformed multipart body throws here; answering 400 keeps it
  // a bad request instead of a 500 that reads like an outage in the logs.
  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Invalid upload body." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }
  if (file.size > 50 * 1024 * 1024) {
    return NextResponse.json({ error: "Maximum size is 50 MB." }, { status: 400 });
  }
  // The public `assets` bucket serves whatever content type is stored, so the
  // type is derived from the extension and never taken from the browser: an
  // HTML or SVG payload uploaded as "application/pdf" would otherwise be
  // rendered by the storage origin.
  const extension = (file.name.split(".").pop() ?? "").toLowerCase();
  const STORED_TYPES: Record<string, string> = {
    pdf: "application/pdf",
    zip: "application/zip",
  };
  const type = STORED_TYPES[extension];
  if (!type) {
    return NextResponse.json(
      { error: "Only PDF (or ZIP) files are accepted." },
      { status: 400 },
    );
  }

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);

  // Percent-encoded names break Supabase storage keys; sanitize instead.
  const safeName = (file.name || "file.pdf").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "file.pdf";
  const storageKey = `${crypto.randomUUID()}/${safeName}`;
  const { error } = await supabase.storage
    .from("assets")
    .upload(storageKey, file, {
      contentType: type,
      cacheControl: "3600",
    });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    fileKey: storageKey,
    fileName: file.name,
    fileSize: file.size,
  });
}
