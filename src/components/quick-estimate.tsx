"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { Product } from "@/modules/catalog/products";
import { familyColor } from "@/modules/catalog/family";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/i18n/format";
import { useDict } from "@/i18n/context";
import { formatNumber } from "@/i18n/format";
import { productName } from "@/i18n/catalog";

export function QuickEstimate({ products }: { products: Product[] }) {
  const { locale, dict } = useDict();
  const [slug, setSlug] = useState(products[0]?.slug ?? "");
  const [quantity, setQuantity] = useState(250);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const product = products.find((p) => p.slug === slug);
  const family = familyColor(slug);

  useEffect(() => {
    if (!product) return;
    const options = Object.fromEntries(
      product.optionGroups.map((g) => [g.name, g.options[0].value]),
    );
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            product_id: slug,
            qty: quantity,
            options,
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        setEstimate(res.ok ? data.totalCents : null);
      } catch {
        setEstimate(null);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [slug, quantity, product]);

  return (
    <div className="rounded-card border border-border bg-surface p-8">
      <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        {dict.landing.estimatorTitle}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {products.map((p) => {
          const c = familyColor(p.slug);
          const active = p.slug === slug;
          return (
            <button
              key={p.slug}
              type="button"
              aria-pressed={active}
              onClick={() => setSlug(p.slug)}
              className={cn(
                "flex min-h-11 items-center border px-3.5 text-sm transition-colors duration-300",
                active
                  ? "border-transparent text-background"
                  : "border-border bg-surface hover:border-foreground",
              )}
              style={active ? { background: c.fg } : undefined}
            >
              {productName(dict, p.slug, p.name)}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {[100, 250, 500, 1000].map((q) => (
          <button
            key={q}
            type="button"
            aria-pressed={quantity === q}
            onClick={() => setQuantity(q)}
            className={cn(
              "flex min-h-11 items-center border px-3.5 font-label text-xs uppercase tracking-[0.06em] transition-colors duration-300",
              quantity === q
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-surface text-muted-foreground hover:border-foreground",
            )}
          >
            {q}
          </button>
        ))}
      </div>
      <div className="mt-6 flex items-baseline justify-between border-t border-border pt-5">
        <span className="text-sm text-muted-foreground">
          {formatNumber(quantity, locale)} × {productName(dict, slug, product?.name ?? slug)}
        </span>
        <motion.span
          key={estimate ?? "loading"}
          initial={{ opacity: 0.4 }}
          animate={{ opacity: 1 }}
          className="font-display text-4xl font-bold"
          style={{ color: family.fg }}
        >
          {loading && estimate === null
            ? "…"
            : estimate !== null
              ? formatPrice(estimate, locale)
              : "—"}
        </motion.span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {dict.landing.estimatorVatNote}
      </p>
      <Link
        href={`/products/${slug}/order`}
        className="group mt-6 inline-flex items-center gap-2 border border-foreground bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e]"
      >
        {dict.landing.configure} {productName(dict, slug, product?.name ?? slug)}
        <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
      </Link>
    </div>
  );
}
