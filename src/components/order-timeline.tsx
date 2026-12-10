"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ORDER_STATUS_FLOW, type OrderStatus } from "@/modules/orders/status";
import { useDict } from "@/i18n/context";

const STATUS_COLOR: Record<OrderStatus, { fg: string; soft: string }> = {
  awaiting_payment: { fg: "var(--warning)", soft: "var(--warning-soft)" },
  paid_on_hold: { fg: "var(--info)", soft: "var(--info-soft)" },
  proof_sent: { fg: "var(--violet)", soft: "var(--violet-soft)" },
  proof_approved: { fg: "var(--violet)", soft: "var(--violet-soft)" },
  received: { fg: "var(--accent)", soft: "var(--accent-soft)" },
  prepress_check: { fg: "var(--accent)", soft: "var(--accent-soft)" },
  proof_approval: { fg: "var(--accent)", soft: "var(--accent-soft)" },
  printing: { fg: "var(--accent)", soft: "var(--accent-soft)" },
  ready: { fg: "var(--success)", soft: "var(--success-soft)" },
  payment_failed: { fg: "#dc2626", soft: "#fee2e2" },
  payment_expired: { fg: "var(--warning)", soft: "var(--warning-soft)" },
  canceled: { fg: "#dc2626", soft: "#fee2e2" },
};

export function OrderTimeline({ status }: { status: OrderStatus }) {
  const { dict } = useDict();
  const reduced = useReducedMotion();
  const currentIndex = ORDER_STATUS_FLOW.indexOf(status);
  const offFlow = currentIndex === -1;

  return (
    <div>
      {offFlow && (
        <p
          className="mb-4 border-l-2 p-3 text-sm"
          style={{ borderColor: STATUS_COLOR[status].fg, backgroundColor: STATUS_COLOR[status].soft }}
        >
          <span className="font-medium">{dict.orders.status[status]}.</span>{" "}
          {dict.orders.offFlow}
        </p>
      )}
    <ol className="flex flex-col gap-0 sm:flex-row sm:items-start sm:gap-2">
      {ORDER_STATUS_FLOW.map((s, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        const color = STATUS_COLOR[s];
        return (
          <li key={s} className="flex flex-1 items-center gap-3 sm:flex-col">
            <motion.span
              initial={reduced ? false : { scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.12, duration: 0.35, ease: "easeOut" }}
              style={
                active
                  ? { backgroundColor: color.soft, color: color.fg, borderColor: color.fg }
                  : {}
              }
              className={cn(
                "flex size-8 shrink-0 items-center justify-center border text-xs font-medium transition-colors duration-300",
                done && "border-success bg-success text-background",
                active && "border-2",
                !done && !active && "border-border bg-surface text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" /> : i + 1}
            </motion.span>
            <span
              className={cn(
                "text-sm",
                active ? "font-medium" : "text-muted-foreground",
                "sm:mt-2 sm:text-center",
              )}
            >
              {dict.orders.status[s]}
            </span>
          </li>
        );
      })}
    </ol>
    </div>
  );
}
