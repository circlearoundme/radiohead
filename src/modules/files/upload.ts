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

  const key = `${crypto.randomUUID()}/${encodeURIComponent(file.name)}`;
  onProgress?.(20);

  const { error } = await supabase.storage
    .from("order-files")
    .upload(key, file, {
      contentType: "application/pdf",
      cacheControl: "3600",
    });
  if (error) throw error;
  onProgress?.(100);

  return key;
}
