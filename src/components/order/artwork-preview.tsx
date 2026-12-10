"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { Dict } from "@/i18n/en";
import { interpolate } from "@/i18n/format";
import type { OpenedPdf } from "@/modules/files/pdf";
import type { UploadedFile } from "./types";

// What the printer will receive, rendered from the file itself. A PDF is
// rasterised one page at a time by PDF.js; an image is shown from the signed URL.
export function ArtworkPreview({
  uploaded,
  previewPdf,
  previewPage,
  setPreviewPage,
  previewUrl,
  previewLoading,
  previewError,
  dict,
}: {
  uploaded: UploadedFile | null;
  previewPdf: OpenedPdf | null;
  previewPage: number;
  setPreviewPage: (update: (page: number) => number) => void;
  previewUrl: string | null;
  previewLoading: boolean;
  previewError: string | null;
  dict: Dict;
}) {
  if (!uploaded) return null;

  return (
    <section>
      <h3 className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        {dict.configurator.previewHeading}
      </h3>
      <div className="mt-3 rounded-card border border-border bg-surface p-5">
        {previewLoading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-accent-ink" />
            {dict.configurator.previewLoading}
          </p>
        )}
        {previewError && !previewLoading && (
          <p className="border-l-2 border-accent bg-accent-soft p-3 text-sm">
            {previewError}
          </p>
        )}
        {previewPdf && !previewLoading && (
          <>
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {previewPdf.pageCount} page{previewPdf.pageCount > 1 ? "s" : ""} ·{" "}
              {previewPdf.widthMm} × {previewPdf.heightMm} mm
            </p>
            <PdfPreview
              pdf={previewPdf}
              page={previewPage}
              label={interpolate(dict.configurator.pageOf, {
                page: previewPage,
                total: previewPdf.pageCount,
              })}
            />
            {previewPdf.pageCount > 1 && (
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  aria-label={dict.configurator.prevPage}
                  disabled={previewPage <= 1}
                  onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                  className="flex size-9 items-center justify-center border border-border transition-colors hover:border-foreground disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="font-label text-xs text-muted-foreground">
                  {interpolate(dict.configurator.pageOf, {
                    page: previewPage,
                    total: previewPdf.pageCount,
                  })}
                </span>
                <button
                  type="button"
                  aria-label={dict.configurator.nextPage}
                  disabled={previewPage >= previewPdf.pageCount}
                  onClick={() =>
                    setPreviewPage((p) => Math.min(previewPdf.pageCount, p + 1))
                  }
                  className="flex size-9 items-center justify-center border border-border transition-colors hover:border-foreground disabled:opacity-40"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </>
        )}
        {previewUrl && !previewLoading && (
          <Image
            src={previewUrl}
            alt={uploaded.name}
            width={0}
            height={0}
            sizes="100vw"
            className="max-h-96 w-auto border border-border"
            // Signed, short-lived Supabase URLs: no optimizer, just
            // lazy-loading and stable markup.
            unoptimized
          />
        )}
      </div>
    </section>
  );
}

function PdfPreview({
  pdf,
  page,
  label,
}: {
  pdf: OpenedPdf;
  page: number;
  label: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    pdf.renderPage(page).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [pdf, page]);

  if (!url) {
    return (
      <div className="mt-3 flex h-48 w-32 items-center justify-center border border-border bg-muted">
        <Loader2 className="size-5 animate-spin text-accent-ink" />
      </div>
    );
  }

  return (
    // A rasterised PDF page held as a data URL, not a network image: the
    // optimizer has nothing to fetch and nothing to resize.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={label} className="mt-3 w-40 border border-border" />
  );
}