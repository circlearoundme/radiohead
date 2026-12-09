export async function uploadOrderFile(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const [{ getSupabaseBrowserClient }] = await Promise.all([
    import("@/lib/supabase/client"),
  ]);
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  // Storage RLS (0012) requires signed-in uploads to live under the user's
  // own prefix: artwork/<uid>/... — a bare uuid prefix is rejected with 403.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const prefix = user?.id;
  if (!prefix) {
    throw new Error("Sign in before uploading a proof.");
  }

  const [{ safeFileName }] = await Promise.all([import("./tus-upload")]);
  const key = `${prefix}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  onProgress?.(20);

  const { error } = await supabase.storage
    .from("artwork")
    .upload(key, file, {
      contentType: file.type || "application/octet-stream",
      cacheControl: "3600",
    });
  if (error) throw error;
  onProgress?.(100);

  return key;
}
