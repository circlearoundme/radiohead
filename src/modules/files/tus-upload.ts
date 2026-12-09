import * as tus from "tus-js-client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeFileName } from "./limits";

export {
  ACCEPTED_EXTENSIONS,
  ACCEPT_ATTRIBUTE,
  hasAcceptedExtension,
  maxFileSizeMb,
  safeFileName,
} from "./limits";

export type UploadState = {
  status: "idle" | "uploading" | "paused" | "done" | "error";
  percent: number;
  storageKey: string | null;
  error: string | null;
};

export function tusConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function artworkStorageKey(file: File, prefix: string): string {
  return `${prefix}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
}

// The upload path prefix and the bearer token both come from the browser's own
// session. Minting them server-side meant handing the raw access token to any
// caller of an endpoint; the browser client already holds it in its cookie.
export async function uploadTarget(): Promise<{
  prefix: string;
  token: string | null;
}> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return { prefix: "guest", token: null };
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return {
    prefix: session?.user?.id ?? "guest",
    token: session?.access_token ?? null,
  };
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
