import type { Turnaround } from "@/modules/pricing/engine";
import type { DeliveryMethod } from "@/modules/pricing/tax";

// The configurator's shape, shared by the page and the three hooks it uses.
export type OptionState = Record<string, string>;

export type OrderState = {
  size: string;
  customWidth: string;
  customHeight: string;
  options: OptionState;
  quantity: number;
  turnaround: Turnaround;
  delivery: DeliveryMethod;
  vatId: string;
};

export type Estimate = {
  unitPriceCents: number;
  subtotalCents: number;
  deliveryCents: number;
  totalCents: number;
  sizeMultiplier: number;
  netCents?: number;
  vatCents?: number;
  vatRate?: number;
};

export type UploadedFile = {
  name: string;
  sizeBytes: number;
  storageKey: string;
  recordId: string;
};

// The custom size in the shape the price API wants. The page derives it for the
// validity check and the submit; the price effect derives it again inside its
// own body, which is what lets that effect depend on `order` alone instead of a
// fresh object every render.
export function customSizeOf(
  order: OrderState,
): { widthMm: number; heightMm: number } | null {
  if (order.size !== "custom") return null;
  return {
    widthMm: Number(order.customWidth),
    heightMm: Number(order.customHeight),
  };
}
