export const DEFAULT_VAT_RATE = 20;

export function vatRate(): number {
  const raw = Number(process.env.NEXT_PUBLIC_VAT_RATE);
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : DEFAULT_VAT_RATE;
}

export function vatFromGross(grossCents: number): { netCents: number; vatCents: number } {
  const rate = vatRate();
  const net = Math.round(grossCents / (1 + rate / 100));
  return { netCents: net, vatCents: grossCents - net };
}

export const DELIVERY = {
  pickup: { label: "Pickup", feeCents: 0 },
  courier: {
    label: "Courier delivery",
    feeCents: Number(process.env.NEXT_PUBLIC_DELIVERY_FEE_CENTS) || 900,
  },
} as const;

export type DeliveryMethod = keyof typeof DELIVERY;

export function deliveryFeeCents(method: DeliveryMethod | undefined): number {
  return DELIVERY[method ?? "pickup"].feeCents;
}
