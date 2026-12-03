export const DEFAULT_VAT_RATE = 21;

export function vatRate(): number {
  const raw = Number(process.env.NEXT_PUBLIC_VAT_RATE);
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : DEFAULT_VAT_RATE;
}

export function vatFromGross(grossCents: number): { netCents: number; vatCents: number } {
  const rate = vatRate();
  const net = Math.round(grossCents / (1 + rate / 100));
  return { netCents: net, vatCents: grossCents - net };
}

function courierFeeCents(): number {
  const raw = Number(process.env.NEXT_PUBLIC_DELIVERY_FEE_CENTS);
  return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 900;
}

export const DELIVERY = {
  pickup: { label: "Pickup", feeCents: 0 },
  courier: {
    label: "Courier delivery",
    feeCents: courierFeeCents(),
  },
} as const;

export type DeliveryMethod = keyof typeof DELIVERY;

export function deliveryFeeCents(method: DeliveryMethod | undefined): number {
  return DELIVERY[method ?? "pickup"].feeCents;
}
