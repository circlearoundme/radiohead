export type OrderStatus =
  | "awaiting_payment"
  | "paid_on_hold"
  | "proof_sent"
  | "proof_approved"
  | "received"
  | "prepress_check"
  | "proof_approval"
  | "printing"
  | "ready"
  | "payment_failed"
  | "payment_expired"
  | "canceled";

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  "awaiting_payment",
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "prepress_check",
  "printing",
  "ready",
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: "Awaiting payment",
  paid_on_hold: "Paid, on hold",
  proof_sent: "Proof sent",
  proof_approved: "Proof approved",
  received: "Received",
  prepress_check: "Prepress check",
  proof_approval: "Proof approval",
  printing: "Printing",
  ready: "Ready",
  payment_failed: "Payment failed",
  payment_expired: "Checkout expired",
  canceled: "Canceled",
};

const TERMINAL: OrderStatus[] = ["ready", "canceled"];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (to === "canceled" && !TERMINAL.includes(from)) return true;
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    awaiting_payment: ["paid_on_hold"],
    paid_on_hold: ["proof_sent"],
    proof_sent: ["proof_approved"],
    proof_approved: ["prepress_check"],
    received: ["prepress_check"],
    prepress_check: ["printing"],
    proof_approval: ["printing"],
    printing: ["ready"],
    ready: [],
    payment_failed: ["awaiting_payment"],
    payment_expired: ["awaiting_payment"],
    canceled: [],
  };
  return allowed[from]?.includes(to) ?? false;
}
