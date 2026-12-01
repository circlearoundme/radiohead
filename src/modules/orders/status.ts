export type OrderStatus =
  | "awaiting_payment"
  | "received"
  | "prepress_check"
  | "proof_approval"
  | "printing"
  | "ready";

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  "awaiting_payment",
  "received",
  "prepress_check",
  "proof_approval",
  "printing",
  "ready",
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: "Awaiting payment",
  received: "Received",
  prepress_check: "Prepress check",
  proof_approval: "Proof approval",
  printing: "Printing",
  ready: "Ready",
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === "awaiting_payment" && to === "received") return true;
  if (from === "received" && to === "prepress_check") return true;
  if (from === "prepress_check" && to === "proof_approval") return true;
  if (from === "proof_approval" && to === "printing") return true;
  if (from === "printing" && to === "ready") return true;
  return false;
}
