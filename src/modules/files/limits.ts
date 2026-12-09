// Server-safe file limits. Kept free of tus-js-client so route handlers can
// enforce the same rules the browser applies before an upload starts.

export const ACCEPTED_EXTENSIONS = [
  "pdf",
  "tif",
  "tiff",
  "png",
  "jpg",
  "jpeg",
  "ai",
  "eps",
  "ps",
] as const;

export const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(",");

export function maxFileSizeMb(): number {
  const raw = Number(process.env.NEXT_PUBLIC_MAX_FILE_MB);
  return Number.isFinite(raw) && raw > 0 ? raw : 50;
}

export function hasAcceptedExtension(filename: string): boolean {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return (ACCEPTED_EXTENSIONS as readonly string[]).includes(ext);
}

// Supabase rejects storage keys containing `%` (the TUS endpoint answers
// "Invalid key"), so percent-encoding filenames breaks uploads with spaces
// and accents. Sanitize to safe characters instead.
export function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "file";
}
