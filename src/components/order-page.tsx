"use client";

import Image from "next/image";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, FileUp, Loader2, Pause, Play, RotateCcw, X } from "lucide-react";
import type { Product } from "@/modules/catalog/products";
import type { Turnaround } from "@/modules/pricing/engine";
import { DELIVERY, vatRate, type DeliveryMethod } from "@/modules/pricing/tax";
import { openPdf, type OpenedPdf } from "@/modules/files/pdf";
import { placeOrder } from "@/modules/orders/place-order";
import { fileMatchesMagicBytes } from "@/modules/files/magic";
import { saveLocalOrder } from "@/modules/orders/local";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  ACCEPT_ATTRIBUTE,
  createArtworkUpload,
  uploadTarget,
  hasAcceptedExtension,
  maxFileSizeMb,
  tusConfigured,
  artworkStorageKey,
  type UploadState,
} from "@/modules/files/tus-upload";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/i18n/format";
import { useDict } from "@/i18n/context";
import { formatNumber, interpolate } from "@/i18n/format";
import { productName } from "@/i18n/catalog";

type OptionState = Record<string, string>;

type OrderState = {
  size: string;
  customWidth: string;
  customHeight: string;
  options: OptionState;
  quantity: number;
  turnaround: Turnaround;
  delivery: DeliveryMethod;
  vatId: string;
};

type Estimate = {
  unitPriceCents: number;
  subtotalCents: number;
  deliveryCents: number;
  totalCents: number;
  sizeMultiplier: number;
  netCents?: number;
  vatCents?: number;
  vatRate?: number;
};

type UploadedFile = {
  name: string;
  sizeBytes: number;
  storageKey: string;
  recordId: string;
};

function RadioChip({
  checked,
  name,
  value,
  onChange,
  children,
}: {
  checked: boolean;
  name: string;
  value: string;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2 border px-4 text-sm transition-colors duration-300",
        checked
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-surface text-foreground hover:border-foreground",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="accent-accent size-3"
      />
      {children}
    </label>
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
  }
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}

export function OrderPage({
  product,
  minOrderCents = 0,
}: {
  product: Product;
  minOrderCents?: number;
}) {
  const { locale, dict } = useDict();
  const router = useRouter();
  const [order, setOrder] = useState<OrderState>({
    size: product.sizes[0]?.value ?? "custom",
    customWidth: "",
    customHeight: "",
    options: {},
    quantity: product.defaultQuantity,
    turnaround: "standard",
    delivery: "pickup",
    vatId: "",
  });

  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [pricing, setPricing] = useState(false);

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

  const [previewPdf, setPreviewPdf] = useState<OpenedPdf | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const missingOptions = product.optionGroups.filter(
    (g) => !order.options[g.name],
  );

  const customSize =
    order.size === "custom"
      ? {
          widthMm: Number(order.customWidth),
          heightMm: Number(order.customHeight),
        }
      : null;

  const customSizeValid =
    order.size !== "custom" ||
    (Number.isFinite(customSize?.widthMm) &&
      customSize &&
      customSize.widthMm >= 1 &&
      customSize.widthMm <= 10000 &&
      customSize.heightMm >= 1 &&
      customSize.heightMm <= 10000);

  const configurationValid =
    missingOptions.length === 0 && customSizeValid && order.quantity >= 1;

  useEffect(() => {
    if (!configurationValid) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPricing(true);
      try {
        const res = await fetch("/api/price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            product_id: product.slug,
            size: order.size === "custom" ? undefined : order.size,
            qty: order.quantity,
            options: order.options,
            customSize: order.size === "custom" ? customSize : null,
            turnaround: order.turnaround,
            delivery: order.delivery,
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not compute a price.");
        setEstimate(data);
        setEstimateError(null);
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setEstimate(null);
          setEstimateError(
            e instanceof Error ? e.message : "Could not compute a price.",
          );
        }
      } finally {
        setPricing(false);
      }
    }, 400);

    return () => {
      controller.abort();
      clearTimeout(timer);
      setPricing(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.slug, order, dict]);

  const shownEstimate = configurationValid ? estimate : null;
  // The minimum-order floor applies to the displayed total exactly like it
  // does on the server at placement.
  const flooredEstimate =
    shownEstimate && minOrderCents > shownEstimate.totalCents
      ? { ...shownEstimate, totalCents: minOrderCents }
      : shownEstimate;

  // What stands between the customer and the order — shown as chips under
  // the greyed-out submit button so it is never a mystery why it is disabled.
  const missingSteps: string[] = missingOptions.map((g) => g.label);
  if (order.size === "custom" && !customSizeValid)
    missingSteps.push(dict.configurator.missingSize);
  if (!uploaded) missingSteps.push(dict.configurator.missingFile);
  if (!termsAccepted) missingSteps.push(dict.configurator.missingTerms);

  async function submitOrder() {
    if (!uploaded || !termsAccepted || !shownEstimate) return;
    setPlacing(true);
    setPlaceError(null);
    const localOrderId = isSupabaseConfigured() ? null : crypto.randomUUID();
    if (localOrderId) {
      saveLocalOrder({
        id: localOrderId,
        productSlug: product.slug,
        productName:
          productName(dict, product.slug, product.name),
        quantity: order.quantity,
        sizeLabel: selectedSizeLabel,
        turnaround: order.turnaround,
        delivery: order.delivery,
        totalCents: shownEstimate.totalCents,
        status: "awaiting_payment",
        createdAt: new Date().toISOString(),
      });
    }
    try {
      const result = await placeOrder({
        product_id: product.slug,
        qty: order.quantity,
        options: order.options,
        customSize: order.size === "custom" ? customSize : null,
        turnaround: order.turnaround,
        delivery: order.delivery,
        vatId: order.vatId || undefined,
        clientOrderId: localOrderId ?? undefined,
        size: order.size === "custom" ? undefined : order.size,
        fileIds: [uploaded.recordId],
        termsAccepted: true,
      });
      if (result?.redirectTo) {
        router.push(result.redirectTo);
        return;
      }
      if (result?.error) setPlaceError(result.error);
    } catch (e) {
      setPlaceError(e instanceof Error ? e.message : "Could not place the order.");
    } finally {
      setPlacing(false);
    }
  }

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

  const selectedSizeLabel =
    order.size === "custom"
      ? `Custom ${order.customWidth || "?"} × ${order.customHeight || "?"} mm`
      : product.sizes.find((s) => s.value === order.size)?.label ?? "";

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploaded]);

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-8">
        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.size}
          </legend>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={dict.configurator.size}>
            {product.sizes.map((s) => (
              <RadioChip
                key={s.value}
                name="size"
                value={s.value}
                checked={order.size === s.value}
                onChange={() => setOrder((o) => ({ ...o, size: s.value }))}
              >
                {s.label}
              </RadioChip>
            ))}
            <RadioChip
              name="size"
              value="custom"
              checked={order.size === "custom"}
              onChange={() => setOrder((o) => ({ ...o, size: "custom" }))}
            >
              {dict.configurator.customSize}
            </RadioChip>
          </div>
          {order.size === "custom" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                max={10000}
                value={order.customWidth}
                onChange={(e) =>
                  setOrder((o) => ({ ...o, customWidth: e.target.value }))
                }
                placeholder={dict.configurator.width}
                className="w-32 border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              />
              <span className="text-muted-foreground">×</span>
              <input
                type="number"
                min={1}
                max={10000}
                value={order.customHeight}
                onChange={(e) =>
                  setOrder((o) => ({ ...o, customHeight: e.target.value }))
                }
                placeholder={dict.configurator.height}
                className="w-32 border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              />
              <p className="w-full text-sm text-muted-foreground">
                {dict.configurator.customHint}
              </p>
            </div>
          )}
        </fieldset>

        {product.optionGroups.map((g) => (
          <fieldset key={g.name}>
            <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {g.label} <span className="text-accent-ink">*</span>
            </legend>
            <div
              className="mt-3 flex flex-wrap gap-2"
              role="radiogroup"
              aria-label={g.label}
            >
              {g.options.map((o) => (
                <RadioChip
                  key={o.value}
                  name={g.name}
                  value={o.value}
                  checked={order.options[g.name] === o.value}
                  onChange={() =>
                    setOrder((s) => ({
                      ...s,
                      options: { ...s.options, [g.name]: o.value },
                    }))
                  }
                >
                  {o.label}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {o.priceModifierCents === 0
                      ? "included"
                      : `+ ${formatPrice(o.priceModifierCents, locale)}`}
                  </span>
                </RadioChip>
              ))}
            </div>
          </fieldset>
        ))}

        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.quantity}
          </legend>
          <input
            type="number"
            min={1}
            max={product.maxQuantity}
            value={order.quantity || ""}
            onChange={(e) => {
              if (e.target.value === "") {
                setOrder((o) => ({ ...o, quantity: 0 }));
                return;
              }
              const q = Number(e.target.value);
              if (q >= 0 && q <= product.maxQuantity) {
                setOrder((o) => ({ ...o, quantity: q }));
              }
            }}
            className="mt-3 w-28 border border-border bg-surface px-4 py-2 text-center text-sm focus-visible:outline-none focus-visible:border-accent"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {product.tiers.map((t) => {
              const inTier =
                order.quantity >= t.min &&
                (t.max == null || order.quantity <= t.max);
              return (
              <RadioChip
                key={t.min}
                name="tier"
                value={String(t.min)}
                checked={inTier}
                onChange={() => setOrder((o) => ({ ...o, quantity: t.min }))}
              >
                {t.min}+
                <span className="ml-2 text-xs text-muted-foreground">
                  = {formatPrice(t.unitPriceCents, locale)}{dict.configurator.perUnit}
                </span>
              </RadioChip>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.turnaround}
          </legend>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Turnaround">
            {product.turnaround.map((t) => (
              <RadioChip
                key={t}
                name="turnaround"
                value={t}
                checked={order.turnaround === t}
                onChange={() => setOrder((o) => ({ ...o, turnaround: t }))}
              >
                {t === "standard" ? dict.configurator.standard : dict.configurator.express}
              </RadioChip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.configurator.delivery}
          </legend>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Delivery">
            {(Object.keys(DELIVERY) as DeliveryMethod[]).map((d) => (
              <RadioChip
                key={d}
                name="delivery"
                value={d}
                checked={order.delivery === d}
                onChange={() => setOrder((o) => ({ ...o, delivery: d }))}
              >
                {d === "pickup" ? dict.configurator.pickup : dict.configurator.courier}
                <span className="ml-2 text-xs text-muted-foreground">
                  {DELIVERY[d].feeCents === 0
                    ? dict.configurator.free
                    : `+ ${formatPrice(DELIVERY[d].feeCents, locale)}`}
                </span>
              </RadioChip>
            ))}
          </div>
        </fieldset>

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

        {uploaded && (
          <section>
            <h3 className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              Preview
            </h3>
            <div className="mt-3 rounded-card border border-border bg-surface p-5">
              {previewLoading && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-accent-ink" />
                  Loading preview…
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
                  <PdfPreview pdf={previewPdf} page={previewPage} />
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
                        Page {previewPage} of {previewPdf.pageCount}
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
        )}

        {uploaded && (
          <section className="rounded-card border border-border bg-surface p-6">
            <h3 className="font-display text-2xl font-bold">{dict.configurator.review.title}</h3>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{dict.configurator.review.size}</dt>
                <dd className="text-right">{selectedSizeLabel}</dd>
              </div>
              {product.optionGroups.map((g) => (
                <div key={g.name} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{g.label}</dt>
                  <dd className="text-right">
                    {g.options.find((o) => o.value === order.options[g.name])?.label ?? "—"}
                  </dd>
                </div>
              ))}
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{dict.configurator.quantity}</dt>
                <dd>{formatNumber(order.quantity, locale)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{dict.configurator.review.turnaround}</dt>
                <dd className="capitalize">{order.turnaround === "standard" ? dict.configurator.standard : dict.configurator.express}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{dict.configurator.review.artwork}</dt>
                <dd className="text-right">{uploaded.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{dict.configurator.review.price}</dt>
                <dd className="text-right font-medium">
                  {flooredEstimate ? formatPrice(flooredEstimate.totalCents, locale) : "—"}
                </dd>
              </div>
            </dl>

            {flooredEstimate && (
              <dl className="mt-4 space-y-1 border-t border-border pt-4 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <dt>{dict.configurator.delivery}</dt>
                  <dd>
                    {order.delivery === "courier"
                      ? `${dict.configurator.courier} + ${formatPrice(flooredEstimate.deliveryCents, locale)}`
                      : `${dict.configurator.pickup} · ${dict.configurator.free}`}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>{dict.configurator.net}</dt>
                  <dd>
                    {formatPrice(flooredEstimate.netCents ?? flooredEstimate.totalCents, locale)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>
                    {dict.configurator.vat} ({flooredEstimate.vatRate ?? vatRate()}%)
                  </dt>
                  <dd>{formatPrice(flooredEstimate.vatCents ?? 0, locale)}</dd>
                </div>
              </dl>
            )}

            {flooredEstimate &&
              minOrderCents > (shownEstimate?.totalCents ?? 0) && (
                <p className="mt-4 border-l-2 border-accent bg-accent-soft/60 p-3 text-xs">
                  {interpolate(dict.configurator.minOrderNote, {
                    min: formatPrice(minOrderCents, locale),
                  })}
                </p>
              )}

            <label className="mt-4 block">
              <span className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
                {dict.configurator.vatIdLabel}
              </span>
              <input
                type="text"
                value={order.vatId}
                onChange={(e) =>
                  setOrder((o) => ({ ...o, vatId: e.target.value }))
                }
                placeholder={dict.configurator.vatIdPlaceholder}
                className="mt-2 w-full border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:border-accent"
              />
            </label>

            <label className="mt-6 flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-1 size-4 accent-accent"
              />
              <span className="text-muted-foreground">
                {dict.configurator.terms}
              </span>
            </label>

            <button
              type="button"
              onClick={submitOrder}
              disabled={
                missingSteps.length > 0 ||
                placing ||
                registering ||
                pricing ||
                !shownEstimate
              }
              className="mt-6 w-full border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e] disabled:opacity-55"
            >
              {registering
                ? dict.configurator.uploading
                : placing || (pricing && !estimate)
                  ? dict.configurator.placing
                  : dict.configurator.placeOrder}
            </button>
            {missingSteps.length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span className="font-label uppercase tracking-[0.06em]">
                  {dict.configurator.stillNeeded}:
                </span>
                {missingSteps.map((step) => (
                  <span
                    key={step}
                    className="rounded-full border border-border px-2.5 py-1"
                  >
                    {step}
                  </span>
                ))}
              </p>
            )}
            {placeError && (
              <p className="mt-3 border-l-2 border-danger bg-danger-soft p-3 text-sm text-danger">
                {placeError}
              </p>
            )}
          </section>
        )}
      </div>

      <aside className="h-fit rounded-card border border-border bg-surface p-6 lg:sticky lg:top-24">
        <h2 className="font-display text-2xl font-bold">{dict.configurator.orderSummary}</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">{dict.configurator.review.size}</dt>
            <dd className="text-right">{selectedSizeLabel}</dd>
          </div>
          {product.optionGroups.map((g) => (
            <div key={g.name} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{g.label}</dt>
              <dd className="text-right">
                {order.options[g.name]
                  ? g.options.find((o) => o.value === order.options[g.name])
                      ?.label ?? ""
                  : "—"}
              </dd>
            </div>
          ))}
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{dict.configurator.quantity}</dt>
            <dd>{formatNumber(order.quantity, locale)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{dict.configurator.review.turnaround}</dt>
            <dd className="capitalize">{order.turnaround === "standard" ? dict.configurator.standard : dict.configurator.express}</dd>
          </div>
        </dl>
        <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
          <span className="font-medium">{dict.configurator.priceEstimate}</span>
          {pricing && !estimate ? (
            <Loader2 className="size-5 animate-spin text-accent-ink" />
          ) : estimate ? (
            <motion.span
              key={estimate.totalCents}
              initial={{ opacity: 0.4, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              className="font-display text-3xl font-bold text-accent-ink"
            >
              {formatPrice(estimate.totalCents, locale)}
            </motion.span>
          ) : (
            <span className="font-display text-3xl font-bold text-muted-foreground">
              —
            </span>
          )}
        </div>
        {shownEstimate && (
          <p className="mt-2 text-xs text-muted-foreground">
            {formatPrice(shownEstimate.unitPriceCents, locale)}{dict.configurator.perUnit}
            {shownEstimate.sizeMultiplier > 1 && ` · size ×${shownEstimate.sizeMultiplier}`}{" "}
            · {shownEstimate.subtotalCents === shownEstimate.totalCents ? "" : "includes turnaround"}
          </p>
        )}
        {estimateError && (
          <p className="mt-2 text-xs text-danger">{estimateError}</p>
        )}
        <p className="mt-3 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
          Estimate only. The final price is confirmed before payment.
        </p>
      </aside>
    </div>
  );
}

function PdfPreview({ pdf, page }: { pdf: OpenedPdf; page: number }) {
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
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`Page ${page} of the artwork`} className="mt-3 w-40 border border-border" />
  );
}
