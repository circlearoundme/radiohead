import * as tus from "tus-js-client";

export type UploadState = {
  status: "idle" | "uploading" | "paused" | "done" | "error";
  percent: number;
  storageKey: string | null;
  error: string | null;
};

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

export function tusConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

// Supabase rejects storage keys containing `%` (the TUS endpoint answers
// "Invalid key"), so percent-encoding filenames breaks uploads with spaces
// and accents. Sanitize to safe characters instead.
export function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "file";
}

export function artworkStorageKey(file: File, prefix: string): string {
  return `${prefix}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
}

export async function uploadPrefix(): Promise<{
  prefix: string;
  token: string | null;
}> {
  try {
    const res = await fetch("/api/uploads", { cache: "no-store" });
    const data = (await res.json()) as {
      prefix?: string;
      token?: string | null;
    };
    return { prefix: data.prefix ?? "guest", token: data.token ?? null };
  } catch {
    return { prefix: "guest", token: null };
  }
}

export function createArtworkUpload(
  file: File,
  key: string,
  onUpdate: (state: UploadState) => void,
  authToken?: string | null,
): {
  start: () => void;
  pause: () => void;
  resume: () => void;
  abort: () => void;
} {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  let lastPercent = 0;
  let uploadUrl: string | null = null;
  let current: tus.Upload | null = null;
  let paused = false;

  function build(resumeUrl: string | null): tus.Upload {
    const upload = new tus.Upload(file, {
      endpoint: `${url}/storage/v1/upload/resumable`,
      uploadUrl: resumeUrl,
      retryDelays: [0, 3000, 5000, 10000],
      headers: {
        Authorization: `Bearer ${authToken || anonKey}`,
        "x-upsert": "false",
      },
      metadata: {
        bucketName: "artwork",
        objectName: key,
        contentType: file.type || "application/octet-stream",
        cacheControl: "3600",
      },
      chunkSize: 6 * 1024 * 1024,
      onProgress: (bytesSent, bytesTotal) => {
        lastPercent = Math.round((bytesSent / bytesTotal) * 100);
        if (!paused) {
          onUpdate({
            status: "uploading",
            percent: lastPercent,
            storageKey: key,
            error: null,
          });
        }
      },
      onSuccess: () => {
        uploadUrl = null;
        onUpdate({
          status: "done",
          percent: 100,
          storageKey: key,
          error: null,
        });
      },
      onError: (error) => {
        if (paused) return;
        uploadUrl = null;
        onUpdate({
          status: "error",
          percent: 0,
          storageKey: null,
          error: error.message || "Upload failed.",
        });
      },
    });
    return upload;
  }

  current = build(null);

  return {
    start: () => {
      paused = false;
      onUpdate({ status: "uploading", percent: 0, storageKey: key, error: null });
      current?.start();
    },
    pause: () => {
      paused = true;
      uploadUrl = current?.url ?? uploadUrl;
      current?.abort();
      onUpdate({
        status: "paused",
        percent: lastPercent,
        storageKey: key,
        error: null,
      });
    },
    resume: () => {
      paused = false;
      if (uploadUrl) {
        current = build(uploadUrl);
        current.start();
        onUpdate({
          status: "uploading",
          percent: lastPercent,
          storageKey: key,
          error: null,
        });
      } else {
        current = build(null);
        current.start();
      }
    },
    abort: () => {
      paused = true;
      current?.abort();
      current = null;
      onUpdate({ status: "idle", percent: 0, storageKey: null, error: null });
    },
  };
}
