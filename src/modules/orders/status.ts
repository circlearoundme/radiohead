// The vocabulary, once. The union type, the admin action's validation and the
// transition route's enum each used to hold their own hand-copied list of these
// twelve strings; adding a status meant finding all three and getting the same
// order right in each.
export const ORDER_STATUSES = [
  "awaiting_payment",
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "received",
  "prepress_check",
  "proof_approval",
  "printing",
  "ready",
  "payment_failed",
  "payment_expired",
  "canceled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// The statuses an operator may choose in the transition route. `payment_failed`
// and `payment_expired` are recorded by the Stripe webhook, and `received` and
// `proof_approval` are enum values from `0001` that nothing ever enters: no edge
// of the state machine leads to them, so offering them only produced a button
// that always failed. They stay in the type (the database column still allows
// them) and out of every list a human picks from.
export const UNREACHABLE_STATUSES: OrderStatus[] = ["received", "proof_approval"];

export const STAFF_SETTABLE_STATUSES = ORDER_STATUSES.filter(
  (status) =>
    status !== "payment_failed" &&
    status !== "payment_expired" &&
    !UNREACHABLE_STATUSES.includes(status),
);

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  "awaiting_payment",
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "prepress_check",
  "printing",
  "ready",
];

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
