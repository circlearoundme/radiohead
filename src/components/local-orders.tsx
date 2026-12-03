"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getLocalOrder, getLocalOrders, type LocalOrder } from "@/modules/orders/local";
import { useDict } from "@/i18n/context";
import { formatPrice } from "@/lib/utils";
import { OrderTimeline } from "@/components/order-timeline";

export function LocalOrdersList() {
  const { dict } = useDict();
  const [orders, setOrders] = useState<LocalOrder[] | null>(null);

  useEffect(() => {
    setOrders(getLocalOrders());
  }, []);

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">
        {dict.orders.local.title}
      </h1>
      <p className="mt-3 max-w-[60ch] text-sm text-muted-foreground">
        {dict.orders.local.note}
      </p>
      <div className="mt-8">
        {orders === null ? null : orders.length > 0 ? (
          <div className="rounded-card border border-border bg-surface">
            {orders.map((o) => (
              <Link
                key={o.id}
                href={`/account/orders/${o.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border p-5 transition-[background-color] duration-300 last:border-b-0 hover:bg-accent-soft/40"
              >
                <span>
                  <span className="block font-mono text-sm">
                    {o.id.slice(0, 8)} · {o.productName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {o.quantity.toLocaleString()} × {o.sizeLabel} ·{" "}
                    {new Date(o.createdAt).toLocaleString()}
                  </span>
                </span>
                <span className="text-right font-medium">
                  {formatPrice(o.totalCents)}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">{dict.orders.local.empty}</p>
        )}
      </div>
    </div>
  );
}

export function LocalOrderDetail({ id }: { id: string }) {
  const { dict } = useDict();
  const [order, setOrder] = useState<LocalOrder | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setOrder(getLocalOrder(id));
    setReady(true);
  }, [id]);

  if (!ready) return null;

  if (!order) {
    return (
      <p className="mt-4 max-w-[52ch] text-muted-foreground">
        {dict.orders.notStored}
      </p>
    );
  }

  return (
    <div>
      <p className="mt-2 text-muted-foreground">
        {order.quantity.toLocaleString()} × {order.productName} ·{" "}
        {order.sizeLabel} · {formatPrice(order.totalCents)}
      </p>
      <div className="mt-12 rounded-card border border-border bg-surface p-6">
        <OrderTimeline status={order.status} />
      </div>
      <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
        {dict.orders.local.emailNote}
      </p>
    </div>
  );
}
