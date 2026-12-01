import { NextResponse } from "next/server";
import { z } from "zod";

const signedUrlSchema = z.object({
  storageKey: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9._%-]{1,150}$/),
});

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

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);
  const { data, error } = await supabase.storage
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
