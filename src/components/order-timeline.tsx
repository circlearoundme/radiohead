"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ORDER_STATUS_FLOW,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from "@/modules/orders/status";

export function OrderTimeline({ status }: { status: OrderStatus }) {
  const currentIndex = ORDER_STATUS_FLOW.indexOf(status);

  return (
    <ol className="flex flex-col gap-0 sm:flex-row sm:items-start sm:gap-2">
      {ORDER_STATUS_FLOW.map((s, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        return (
          <li key={s} className="flex flex-1 items-center gap-3 sm:flex-col">
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: i * 0.15, duration: 0.4, ease: "easeOut" }}
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
                done && "border-accent bg-accent text-white",
                active && "border-accent bg-accent-soft text-accent animate-breathe",
                !done && !active && "border-border bg-card text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" /> : i + 1}
            </motion.span>
            <span
              className={cn(
                "text-sm",
                active ? "font-medium text-foreground" : "text-muted-foreground",
                "sm:mt-2 sm:text-center",
              )}
            >
              {ORDER_STATUS_LABELS[s]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
