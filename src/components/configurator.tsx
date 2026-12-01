"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, FileUp, Loader2, Minus, Plus } from "lucide-react";
import type { Product } from "@/modules/catalog/products";
import {
  calculatePrice,
  type Turnaround,
} from "@/modules/pricing/engine";
import {
  getTier,
  nextTier,
  quantityNeededForNextTier,
} from "@/modules/pricing/tiers";
import { checkPdf, type PdfCheckResult } from "@/modules/files/pdf";
import { formatPrice, cn } from "@/lib/utils";
import { OrderTimeline } from "@/components/order-timeline";

type Config = {
  size: string;
  options: Record<string, string>;
  quantity: number;
  turnaround: Turnaround;
};

function modifierLabel(cents: number) {
  if (cents === 0) return "included";
  return `+ ${formatPrice(cents)}`;
}

function Fieldset({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset>
      <legend className="font-medium">{label}</legend>
      {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-4 py-2 text-sm transition-all duration-300",
        active
          ? "border-accent bg-accent-soft text-accent"
          : "border-border bg-card hover:border-accent",
        disabled && "cursor-not-allowed opacity-40",
      )}
    >
      {children}
    </button>
  );
}

export function Configurator({ product }: { product: Product }) {
  const [config, setConfig] = useState<Config>({
    size: product.sizes[0].value,
    options: Object.fromEntries(
      product.optionGroups.map((g) => [g.name, g.options[0].value]),
    ),
    quantity: product.defaultQuantity,
    turnaround: "standard",
  });
  const [file, setFile] = useState<File | null>(null);
  const [pdfCheck, setPdfCheck] = useState<PdfCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const selections = useMemo(() => {
    const size = product.sizes.find((s) => s.value === config.size)!;
    const optionList = product.optionGroups.map((g) => ({
      group: g.label,
      option: g.options.find((o) => o.value === config.options[g.name])!,
    }));
    return { size, optionList };
  }, [product, config.size, config.options]);

  const price = useMemo(() => {
    const modifiers = [
      {
        name: "size",
        value: selections.size.label,
        priceModifierCents: selections.size.priceModifierCents,
      },
      ...selections.optionList.map(({ option }) => ({
        name: option.value,
        value: option.label,
        priceModifierCents: option.priceModifierCents,
      })),
    ];
    return calculatePrice(
      {
        slug: product.slug,
        basePriceCents: product.basePriceCents,
        tiers: product.tiers,
      },
      modifiers,
      config.quantity,
      config.turnaround,
    );
  }, [product, selections, config.quantity, config.turnaround]);

  const tier = getTier(product, config.quantity);
  const upcomingTier = nextTier(product, config.quantity);
  const needed = quantityNeededForNextTier(product, config.quantity);

  function adjustQuantity(delta: number) {
    setConfig((c) => {
      const q = c.quantity + delta;
      if (q < 1 || q > product.maxQuantity) return c;
      return { ...c, quantity: q };
    });
  }

  async function onFileSelected(f: File) {
    setError(null);
    setFile(f);
    setPdfCheck(null);
    setChecking(true);
    try {
      const result = await checkPdf(f, selections.size);
      setPdfCheck(result);
    } catch {
      setError(
        "That file could not be opened as a PDF. Please check it and try again.",
      );
    } finally {
      setChecking(false);
    }
  }

  async function submit() {
    if (!file) {
      setError("Upload your print file before placing the order.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: product.slug,
          size: config.size,
          options: config.options,
          quantity: config.quantity,
          turnaround: config.turnaround,
          file: {
            name: file.name,
            pageCount: pdfCheck?.pageCount,
            widthMm: pdfCheck?.widthMm,
            heightMm: pdfCheck?.heightMm,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setOrderId(data.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  if (orderId) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mt-12 rounded-2xl border border-border bg-card p-8"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Check className="size-5" />
          </span>
          <div>
            <h2 className="font-display text-3xl">Order received</h2>
            <p className="text-sm text-muted-foreground">
              Order {orderId}. We emailed you a confirmation with the file
              attached.
            </p>
          </div>
        </div>
        <div className="mt-10">
          <OrderTimeline status="received" />
        </div>
        <p className="mt-8 text-sm text-muted-foreground">
          Payment collection goes live with Stripe checkout in the next step
          of the build. Nothing is charged for this order.
        </p>
      </motion.div>
    );
  }

  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-8">
        <Fieldset label="Size" hint="Price per piece shown for each size.">
          {product.sizes.map((s) => (
            <Chip
              key={s.value}
              active={config.size === s.value}
              onClick={() => setConfig((c) => ({ ...c, size: s.value }))}
            >
              {s.label}
              <span className="ml-2 text-xs text-muted-foreground">
                {modifierLabel(s.priceModifierCents)}
              </span>
            </Chip>
          ))}
        </Fieldset>

        {product.optionGroups.map((g) => (
          <Fieldset key={g.name} label={g.label} hint="Extra cost per piece.">
            {g.options.map((o) => (
              <Chip
                key={o.value}
                active={config.options[g.name] === o.value}
                onClick={() =>
                  setConfig((c) => ({
                    ...c,
                    options: { ...c.options, [g.name]: o.value },
                  }))
                }
              >
                {o.label}
                <span className="ml-2 text-xs text-muted-foreground">
                  {modifierLabel(o.priceModifierCents)}
                </span>
              </Chip>
            ))}
          </Fieldset>
        ))}

        <Fieldset
          label="Turnaround"
          hint="Express multiplies the subtotal by 1.35."
        >
          {product.turnaround.map((t) => (
            <Chip
              key={t}
              active={config.turnaround === t}
              onClick={() => setConfig((c) => ({ ...c, turnaround: t }))}
            >
              {t === "standard" ? "Standard" : "Express"}
            </Chip>
          ))}
        </Fieldset>

        <Fieldset
          label="Quantity"
          hint={`Up to ${product.maxQuantity.toLocaleString()}. Larger runs cost less per piece.`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => adjustQuantity(-1)}
              disabled={config.quantity <= 1}
              className="flex size-10 items-center justify-center rounded-full border border-border bg-card transition-colors hover:border-accent disabled:opacity-40"
            >
              <Minus className="size-4" />
            </button>
            <input
              type="number"
              min={1}
              max={product.maxQuantity}
              value={config.quantity}
              onChange={(e) => {
                const q = Number(e.target.value);
                if (q >= 1 && q <= product.maxQuantity) {
                  setConfig((c) => ({ ...c, quantity: q }));
                }
              }}
              className="w-28 rounded-full border border-border bg-card px-4 py-2 text-center text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            />
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => adjustQuantity(1)}
              disabled={config.quantity >= product.maxQuantity}
              className="flex size-10 items-center justify-center rounded-full border border-border bg-card transition-colors hover:border-accent disabled:opacity-40"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {product.tiers.map((t) => (
              <Chip
                key={t.min}
                disabled={t.min > product.maxQuantity}
                active={config.quantity === t.min}
                onClick={() => setConfig((c) => ({ ...c, quantity: t.min }))}
              >
                {t.min}+
                <span className="ml-2 text-xs text-muted-foreground">
                  {formatPrice(t.unitPriceCents)}/pc
                </span>
              </Chip>
            ))}
          </div>
          <AnimatePresence>
            {tier && upcomingTier && needed && (
              <motion.p
                key={upcomingTier.min}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-sm text-muted-foreground"
              >
                Add {needed} more and pay{" "}
                <span className="text-accent">
                  {formatPrice(upcomingTier.unitPriceCents)}
                </span>{" "}
                per piece instead of{" "}
                <span>{formatPrice(tier.unitPriceCents)}</span>.
              </motion.p>
            )}
          </AnimatePresence>
        </Fieldset>

        <Fieldset label="Print file" hint={product.fileHint}>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFileSelected(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex w-full items-center gap-4 rounded-xl border border-dashed border-border bg-card p-6 text-left transition-colors hover:border-accent"
          >
            <FileUp className="size-6 shrink-0 text-accent" />
            <span>
              <span className="block text-sm font-medium">
                {file ? file.name : "Drop a PDF here or click to browse"}
              </span>
              <span className="block text-sm text-muted-foreground">
                {checking
                  ? "Checking page size and count…"
                  : file && pdfCheck
                    ? `${pdfCheck.pageCount} page${pdfCheck.pageCount > 1 ? "s" : ""} · ${pdfCheck.widthMm} × ${pdfCheck.heightMm} mm`
                    : "Checked in your browser before upload."}
              </span>
            </span>
            {checking && <Loader2 className="size-5 animate-spin text-accent" />}
          </button>
        </Fieldset>

        <AnimatePresence>
          {pdfCheck?.thumbnailUrl && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-start gap-4"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pdfCheck.thumbnailUrl}
                alt="First page of the uploaded PDF"
                className="w-24 rounded-lg border border-border"
              />
              {pdfCheck.warnings.length > 0 && (
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {pdfCheck.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <aside className="h-fit rounded-2xl border border-border bg-card p-6 lg:sticky lg:top-6">
        <h2 className="font-display text-2xl">Your quote</h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Size</dt>
            <dd className="text-right">{selections.size.label}</dd>
          </div>
          {selections.optionList.map(({ group, option }) => (
            <div key={group} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{group}</dt>
              <dd className="text-right">{option.label}</dd>
            </div>
          ))}
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Quantity</dt>
            <dd>{config.quantity.toLocaleString()}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Turnaround</dt>
            <dd className="capitalize">{config.turnaround}</dd>
          </div>
        </dl>
        <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Per piece</span>
            <motion.span key={price.unitPriceCents} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}>
              {formatPrice(price.unitPriceCents)}
            </motion.span>
          </div>
          {config.turnaround === "express" && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">Express</span>
              <dd>+35%</dd>
            </div>
          )}
        </div>
        <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
          <span className="font-medium">Total</span>
          <motion.span
            key={price.totalCents}
            initial={{ opacity: 0.4, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25 }}
            className="font-display text-3xl text-accent"
          >
            {formatPrice(price.totalCents)}
          </motion.span>
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="mt-6 w-full rounded-full bg-accent px-6 py-3 text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-accent/25 disabled:opacity-50"
        >
          {submitting ? "Placing order…" : "Place order"}
        </button>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <p className="mt-3 text-xs text-muted-foreground">
          Prices include VAT. Nothing is charged yet.
        </p>
      </aside>
    </div>
  );
}
