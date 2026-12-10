"use client";

import { useEffect, useState, type RefObject } from "react";
import type { Dict } from "@/i18n/en";
import { openPdf, type OpenedPdf } from "@/modules/files/pdf";
import type { UploadedFile } from "./types";

// The preview of what was just uploaded. It reads the signed URL when storage is
// configured and falls back to the File the customer picked, which is why the
// page hands over `selectedFile` as well.
export function useArtworkPreview(
  uploaded: UploadedFile | null,
  selectedFile: RefObject<File | null>,
  dict: Dict,
) {
  const [previewPdf, setPreviewPdf] = useState<OpenedPdf | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadPreview() {
      if (!uploaded || !selectedFile.current) return;
      setPreviewError(null);
      setPreviewPdf(null);
      setPreviewUrl(null);
      setPreviewLoading(true);
      setPreviewPage(1);

      const file = selectedFile.current;
      const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
      const isImage = file.type.startsWith("image/");

      let remoteUrl: string | null = null;
      try {
        const res = await fetch("/api/files/signed-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storageKey: uploaded.storageKey }),
        });
        if (res.ok) {
          const data = await res.json();
          remoteUrl = data.url;
        }
      } catch {
        remoteUrl = null;
      }

      if (cancelled) return;

      try {
        if (isPdf) {
          const source = remoteUrl ?? file;
          const pdf = await openPdf(source);
          if (cancelled) {
            await pdf.destroy();
            return;
          }
          setPreviewPdf(pdf);
        } else if (isImage) {
          setPreviewUrl(remoteUrl ?? URL.createObjectURL(file));
        } else {
          setPreviewError(dict.configurator.previewUnavailable);
        }
      } catch {
        setPreviewError(dict.configurator.previewError);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }
    loadPreview();
    return () => {
      cancelled = true;
    };
    // Deliberately keyed on `uploaded` alone: `selectedFile` is a ref and `dict`
    // changes only when the whole page does, so neither can alter what this
    // effect would fetch. Re-running on them would reload the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploaded]);

  return {
    previewPdf,
    previewPage,
    setPreviewPage,
    previewUrl,
    previewLoading,
    previewError,
  };
}
