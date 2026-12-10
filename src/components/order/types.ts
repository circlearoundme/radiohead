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
