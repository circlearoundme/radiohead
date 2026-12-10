"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileUp, Pause, Play, RotateCcw, X } from "lucide-react";
import type { RefObject } from "react";
import type { Dict } from "@/i18n/en";
import {
  ACCEPT_ATTRIBUTE,
  createArtworkUpload,
  maxFileSizeMb,
  tusConfigured,
  type UploadState,
} from "@/modules/files/tus-upload";
import { formatBytes } from "./format-bytes";
import type { UploadedFile } from "./types";

// The artwork fieldset: the drop target, the progress bar with pause/resume, the
// error line, and the replace/remove pair once a file is registered. It renders
// the three states the upload can be in before it is done -- not chosen, not
// ready, uploaded -- because those are what the customer needs to act on.
export function ArtworkField({
  missingOptions,
  customSizeValid,
  uploaded,
  upload,
  uploader,
  fileInput,
  onFileSelected,
  removeFile,
  dict,
}: {
  missingOptions: { label: string }[];
  customSizeValid: boolean;
  uploaded: UploadedFile | null;
  upload: UploadState;
  uploader: RefObject<ReturnType<typeof createArtworkUpload> | null>;
  fileInput: RefObject<HTMLInputElement | null>;
  onFileSelected: (file: File) => void;
  removeFile: () => void;
  dict: Dict;
}) {
  return (
    <fieldset>
      <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        {dict.configurator.artwork}
      </legend>
      {missingOptions.length > 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {dict.configurator.choose}{" "}
          <span className="text-accent-ink">
            {missingOptions.map((g) => g.label).join(", ")}
          </span>{" "}
          {dict.configurator.chooseMissing}
        </p>
      ) : !customSizeValid ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {dict.configurator.invalidCustom}
        </p>
      ) : uploaded ? (
        <div className="mt-3 flex flex-wrap items-center gap-4 border border-border bg-surface p-5">
          <FileUp className="size-5 text-accent-ink" />
          <div className="flex-1">
            <p className="text-sm font-medium">{uploaded.name}</p>
            <p className="text-sm text-muted-foreground">
              {formatBytes(uploaded.sizeBytes)} · {dict.configurator.uploaded} ·{" "}
              {uploaded.recordId.slice(0, 8)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex items-center gap-1 border border-border px-3 py-1.5 text-sm transition-colors hover:border-foreground"
          >
            <RotateCcw className="size-4" />
            {dict.configurator.replace}
          </button>
          <button
            type="button"
            onClick={removeFile}
            className="flex items-center gap-1 border border-border px-3 py-1.5 text-sm transition-colors hover:border-danger hover:text-danger"
          >
            <X className="size-4" />
            {dict.configurator.remove}
          </button>
        </div>
      ) : (
        <div className="mt-3">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT_ATTRIBUTE}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFileSelected(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={upload.status === "uploading" || upload.status === "paused"}
            className="flex w-full items-center gap-4 border border-dashed border-border bg-surface p-6 text-left transition-colors duration-300 hover:border-accent disabled:opacity-50"
          >
            <FileUp className="size-6 shrink-0 text-accent-ink" />
            <span>
              <span className="block text-sm font-medium">
                {dict.configurator.dropHere}
              </span>
              <span className="block text-sm text-muted-foreground">
                PDF, TIFF, PNG, JPEG, AI, EPS · ≤ {maxFileSizeMb()} MB
                {tusConfigured()
                  ? dict.configurator.uploadHintTus
                  : dict.configurator.uploadHintLocal}
              </span>
            </span>
          </button>

          <AnimatePresence>
            {(upload.status === "uploading" || upload.status === "paused" || upload.status === "error") && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4"
              >
                {upload.status !== "error" && (
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 bg-muted">
                      <div
                        className="h-2 bg-accent transition-[width] duration-300"
                        style={{ width: `${upload.percent}%` }}
                      />
                    </div>
                    <span className="font-label text-xs text-muted-foreground">
                      {upload.percent}%
                    </span>
                    {upload.status === "uploading" ? (
                      <button
                        type="button"
                        aria-label={dict.configurator.pause}
                        onClick={() => uploader.current?.pause()}
                        className="flex size-9 items-center justify-center border border-border transition-colors hover:border-foreground"
                      >
                        <Pause className="size-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={dict.configurator.resume}
                        onClick={() => uploader.current?.resume()}
                        className="flex size-9 items-center justify-center border border-border transition-colors hover:border-foreground"
                      >
                        <Play className="size-4" />
                      </button>
                    )}
                  </div>
                )}
                {upload.status === "error" && (
                  <p className="border-l-2 border-danger bg-danger-soft p-3 text-sm text-danger">
                    {upload.error}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </fieldset>
  );
}
