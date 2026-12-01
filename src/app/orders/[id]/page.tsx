import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { OrderTimeline } from "@/components/order-timeline";
import type { OrderStatus } from "@/modules/orders/status";
import { formatPrice } from "@/lib/utils";

type OrderData = {
  id: string;
  status: OrderStatus;
  totalCents: number;
  productSlug: string;
  quantity: number;
};

async function loadOrder(id: string): Promise<OrderData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, key);

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, total_cents")
    .eq("id", id)
    .maybeSingle();
  if (!order) return null;

  const { data: item } = await supabase
    .from("order_items")
    .select("product_id, quantity")
    .eq("order_id", id)
    .limit(1)
    .maybeSingle();

  return {
    id: order.id,
    status: order.status as OrderStatus,
    totalCents: order.total_cents,
    productSlug: item?.product_id ?? "",
    quantity: item?.quantity ?? 0,
  };
}

async function OrderContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { id } = await params;
  const { paid } = await searchParams;
  const order = await loadOrder(id);

  return (
    <main className="py-16">
      <p className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
        <span className="inline-block size-[9px] bg-accent" />
        Order
      </p>

      {paid === "1" && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          Payment received. Thank you.
        </p>
      )}

      {order ? (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            Order {order.id.slice(0, 8)}
            <span className="text-accent">.</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            {order.quantity.toLocaleString()} × {order.productSlug} ·{" "}
            {formatPrice(order.totalCents)}
          </p>
          <div className="mt-12 rounded-card border border-border bg-surface p-8">
            <OrderTimeline status={order.status} />
          </div>
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            Order {id.slice(0, 8)}
            <span className="text-accent">.</span>
          </h1>
          <p className="mt-4 max-w-[52ch] text-muted-foreground">
            This checkout ran without Supabase configured, so the order was
            accepted but not stored. In production this page shows the live
            production status, from received to ready.
          </p>
          <div className="mt-12 rounded-card border border-border bg-surface p-8">
            <OrderTimeline status="received" />
          </div>
        </>
      )}
    </main>
  );
}

export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
      <Suspense fallback={<main className="py-16" />}>
        <OrderContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
