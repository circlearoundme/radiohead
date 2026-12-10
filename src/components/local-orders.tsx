"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  getLocalOrder,
  getLocalOrders,
  type LocalOrder,
} from "@/modules/orders/local";
import { useDict } from "@/i18n/context";
import { formatPrice } from "@/i18n/format";
import { OrderTimeline } from "@/components/order-timeline";
import { formatDateTime, formatNumber } from "@/i18n/format";

const EMPTY: LocalOrder[] = [];
const KEY = "printhub-local-orders";

// localStorage-backed store for useSyncExternalStore. The snapshot is cached
// by the raw storage string so React sees a stable reference between calls.
let snapshotCache: { raw: string | null; value: LocalOrder[] } | null = null;

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSnapshot(): LocalOrder[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (snapshotCache && snapshotCache.raw === raw) return snapshotCache.value;
  const value = raw ? getLocalOrders() : EMPTY;
  snapshotCache = { raw, value };
  return value;
}

function getServerSnapshot(): LocalOrder[] {
  return EMPTY;
}

const noopSubscribe = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

// True only after hydration on the client; false during SSR and the
// pre-hydration paint. Keeps rendering client-only data lint-clean and
// free of hydration mismatches.
function useMounted() {
  return useSyncExternalStore(noopSubscribe, getTrue, getFalse);
}

export function LocalOrdersList() {
  const { locale, dict } = useDict();
  const mounted = useMounted();
  const orders = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return (
    <div>
      <h1 className="font-display text-4xl font-bold tracking-tight">
        {dict.orders.local.title}
      </h1>
      <p className="mt-3 max-w-[60ch] text-sm text-muted-foreground">
        {dict.orders.local.note}
      </p>
      <div className="mt-8">
        {!mounted ? null : orders.length > 0 ? (
          <div className="rounded-card border border-border bg-surface">
            {orders.map((o) => (
              <Link
                key={o.id}
                href={`/account/orders/${o.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border p-5 transition-[background-color] duration-300 last:border-b-0 hover:bg-accent-soft/40"
              >
                <span>
                  <span className="block font-label text-sm">
                    {o.id.slice(0, 8)} · {o.productName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatNumber(o.quantity, locale)} × {o.sizeLabel} ·{" "}
                    {formatDateTime(o.createdAt, locale)}
                  </span>
                </span>
                <span className="text-right font-medium">
                  {formatPrice(o.totalCents, locale)}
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
  const { locale, dict } = useDict();
  const mounted = useMounted();
  const orders = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const order = id && orders.length ? getLocalOrder(id) : null;

  if (!mounted) return null;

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
        {formatNumber(order.quantity, locale)} × {order.productName} ·{" "}
        {order.sizeLabel} · {formatPrice(order.totalCents, locale)}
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
