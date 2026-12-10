"use client";

import { useRef, useState } from "react";
import type { Dict } from "@/i18n/en";
import { interpolate } from "@/i18n/format";
import { fileMatchesMagicBytes } from "@/modules/files/magic";
import {
  artworkStorageKey,
  createArtworkUpload,
  hasAcceptedExtension,
  maxFileSizeMb,
  tusConfigured,
  uploadTarget,
  type UploadState,
} from "@/modules/files/tus-upload";
import { formatBytes } from "./format-bytes";
import type { UploadedFile } from "./types";

// Everything from "the customer picked a file" to "there is a row in
// order_files": the extension and magic-byte checks, the tus upload (or the
// no-storage path), pause/resume, replace and remove. The page keeps no upload
// state of its own.
export function useArtworkUpload(dict: Dict) {
  const [upload, setUpload] = useState<UploadState>({
    status: "idle",
    percent: 0,
    storageKey: null,
    error: null,
  });
  const [uploaded, setUploaded] = useState<UploadedFile | null>(null);
  const [registering, setRegistering] = useState(false);
  const uploader = useRef<ReturnType<typeof createArtworkUpload> | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const selectedFile = useRef<File | null>(null);

  async function onFileSelected(file: File) {
    selectedFile.current = file;
    if (!hasAcceptedExtension(file.name)) {
      setUpload({
        status: "error",
        percent: 0,
        storageKey: null,
        error: interpolate(dict.configurator.uploadError.extension, {
          name: file.name,
        }),
      });
      return;
    }
    const magicOk = await fileMatchesMagicBytes(file);
    if (magicOk === false) {
      setUpload({
        status: "error",
        percent: 0,
        storageKey: null,
        error: interpolate(dict.configurator.uploadError.magic, {
          name: file.name,
          ext: file.name.split(".").pop()?.toUpperCase() ?? "",
        }),
      });
      return;
    }

    if (file.size > maxFileSizeMb() * 1024 * 1024) {
      setUpload({
        status: "error",
        percent: 0,
        storageKey: null,
        error: interpolate(dict.configurator.uploadError.size, {
          name: file.name,
          size: formatBytes(file.size),
          max: maxFileSizeMb(),
        }),
      });
      return;
    }

    const { prefix, token } = await uploadTarget();
    const key = artworkStorageKey(file, prefix);

    if (!tusConfigured()) {
      setUpload({
        status: "uploading",
        percent: 30,
        storageKey: key,
        error: null,
      });
      registerFile(file, key);
      setUpload({
        status: "done",
        percent: 100,
        storageKey: key,
        error: null,
      });
      return;
    }

    const handle = createArtworkUpload(
      file,
      key,
      (state) => {
        setUpload(state);
        if (state.status === "done" && state.storageKey) {
          registerFile(file, key);
        }
      },
      token,
    );
    uploader.current = handle;
    handle.start();
  }

  async function registerFile(file: File, objectKey: string) {
    setRegistering(true);
    try {
      const res = await fetch("/api/orders/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storageKey: objectKey,
          filename: file.name,
          sizeBytes: file.size,
          contentType: file.type || "application/octet-stream",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not register the file.");
      setUploaded({
        name: file.name,
        sizeBytes: file.size,
        storageKey: objectKey,
        recordId: data.id,
      });
    } catch (e) {
      setUpload({
        status: "error",
        percent: 0,
        storageKey: null,
        error: e instanceof Error ? e.message : "Could not register the file.",
      });
    } finally {
      setRegistering(false);
    }
  }

  function removeFile() {
    uploader.current?.abort();
    uploader.current = null;
    setUploaded(null);
    setUpload({ status: "idle", percent: 0, storageKey: null, error: null });
    if (fileInput.current) fileInput.current.value = "";
  }

  return {
    upload,
    uploaded,
    registering,
    uploader,
    fileInput,
    selectedFile,
    onFileSelected,
    removeFile,
  };
}
