"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileDown, X } from "lucide-react";
import type { Asset } from "@/modules/assets/repo";
import { assetDownloadUrl, formatAssetBytes } from "@/modules/assets/repo";
import { formatDate } from "@/i18n/format";

export type AssetCardStrings = {
  download: string;
  category: string;
  updated: string;
  placeholderFile: string;
  noDescription: string;
};

// One asset card; clicking opens a modal with the description and a
// download button (uploaded PDF, or a placeholder file when none).
export function AssetCards({
  assets,
  strings,
}: {
  assets: Asset[];
  strings: AssetCardStrings;
}) {
  const [selected, setSelected] = useState<Asset | null>(null);

  useEffect(() => {
    if (!selected) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {assets.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setSelected(a)}
            className="group rounded-card border border-border bg-surface p-5 text-left transition-[border-color,background-color] duration-300 hover:border-accent hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:border-accent"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-display text-base font-bold tracking-tight transition-colors duration-300 group-hover:text-accent-ink">
                {a.title}
              </span>
              <FileDown className="size-4 shrink-0 text-muted-foreground transition-[color,translate] duration-300 group-hover:translate-x-0.5 group-hover:text-accent-ink" />
            </span>
            {a.category && (
              <span className="mt-1 block font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
                {a.category}
              </span>
            )}
            {a.description && (
              <span className="mt-2 block text-sm text-muted-foreground line-clamp-2">
                {a.description}
              </span>
            )}
          </button>
        ))}
      </div>

      <AnimatePresence>
        {selected && (
          <>
            <motion.button
              type="button"
              aria-label="Close"
              className="motion-managed fixed inset-0 z-40 cursor-default bg-foreground/20 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSelected(null)}
            />
            <div className="fixed inset-0 z-50 flex items-center justify-center p-5">
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label={selected.title}
                className="motion-managed w-full max-w-md rounded-card border border-border bg-surface p-6 shadow-xl"
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="font-display text-2xl font-bold tracking-tight">
                    {selected.title}
                    <span className="text-accent-ink">.</span>
                  </h3>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setSelected(null)}
                    className="flex size-9 items-center justify-center border border-border transition-colors duration-300 hover:border-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {selected.category && (
                  <p className="mt-1 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
                    {strings.category}: {selected.category}
                  </p>
                )}
                <p className="mt-3 text-sm leading-relaxed text-foreground">
                  {selected.description || strings.noDescription}
                </p>
                <p className="mt-3 font-label text-xs text-muted-foreground">
                  {strings.updated} {formatDate(selected.updatedAt, "en")}
                  {selected.fileSize ? ` · ${formatAssetBytes(selected.fileSize)}` : ""}
                </p>
                <a
                  href={assetDownloadUrl(selected)}
                  download
                  className="mt-6 flex min-h-12 items-center justify-center gap-2 border border-transparent bg-accent px-4 py-3 font-semibold text-[#14120e] transition-colors duration-300 hover:border-accent hover:bg-foreground hover:text-background"
                >
                  <FileDown className="size-4" />
                  {strings.download}
                </a>
                <p className="mt-2 text-center font-label text-[11px] text-muted-foreground">
                  {selected.fileName ? "PDF" : strings.placeholderFile}
                </p>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
