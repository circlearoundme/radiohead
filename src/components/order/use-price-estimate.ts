"use client";

import { useEffect, useState } from "react";
import type { Product } from "@/modules/catalog/products";
import type { Estimate, OrderState } from "./types";

// The preview price. Debounced by 400ms and one request in flight at a time: a
// new estimate aborts the one before it, so a fast typist waiting for a number
// costs one request per pause rather than one per keystroke.
export function usePriceEstimate(input: {
  product: Product;
  order: OrderState;
  customSize: { widthMm: number; heightMm: number } | null;
  enabled: boolean;
}) {
  const { product, order, customSize, enabled } = input;
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [pricing, setPricing] = useState(false);

  useEffect(() => {
    if (!enabled) return;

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
  }, [product.slug, order, enabled]);

  return { estimate, estimateError, pricing };
}
