"use client";

import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import type { Product } from "@/modules/catalog/products";
import type { Locale } from "@/i18n";
import type { Dict } from "@/i18n/en";
import { formatNumber, formatPrice, interpolate } from "@/i18n/format";
import type { Estimate, OrderState } from "./types";

// The sticky sidebar. It is the only place the running total appears while the
// customer is still choosing, so it repeats what the review panel will confirm:
// size, options, quantity, turnaround, and the price with its unit breakdown.
export function OrderSummary({
  product,
  order,
  dict,
  locale,
  selectedSizeLabel,
  estimate,
  pricing,
  shownEstimate,
  estimateError,
}: {
  product: Product;
  order: OrderState;
  dict: Dict;
  locale: Locale;
  selectedSizeLabel: string;
  estimate: Estimate | null;
  pricing: boolean;
  shownEstimate: Estimate | null;
  estimateError: string | null;
}) {
  return (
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
                : "–"}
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
            –
          </span>
        )}
      </div>
      {shownEstimate && (
        <p className="mt-2 text-xs text-muted-foreground">
          {formatPrice(shownEstimate.unitPriceCents, locale)}{dict.configurator.perUnit}
          {shownEstimate.sizeMultiplier > 1 &&
            ` · ${interpolate(dict.configurator.sizeMultiplier, {
              factor: shownEstimate.sizeMultiplier,
            })}`}{" "}
          ·{" "}
          {shownEstimate.subtotalCents === shownEstimate.totalCents
            ? ""
            : dict.configurator.includesTurnaround}
        </p>
      )}
      {estimateError && (
        <p className="mt-2 text-xs text-danger">{estimateError}</p>
      )}
      <p className="mt-3 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        {dict.configurator.estimateNote}
      </p>
    </aside>
  );
}
