import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { OrderTimeline } from "@/components/order-timeline";
import { OrderActions } from "@/components/order-actions";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/modules/orders/status";
import { formatPrice } from "@/lib/utils";

type OrderData = {
  id: string;
  status: OrderStatus;
  totalCents: number;
  productSlug: string;
  quantity: number;
  fileName: string | null;
  proofUrl: string | null;
};

async function loadOrder(id: string): Promise<OrderData | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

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

  let proofUrl: string | null = null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    const { createClient } = await import("@supabase/supabase-js");
    const service = createClient(url, serviceKey);
    const { data: proof } = await service
      .from("order_files")
      .select("storage_key, original_filename")
      .eq("order_id", id)
      .eq("role", "proof")
      .limit(1)
      .maybeSingle();
    if (proof) {
      const { data } = await service.storage
        .from("artwork")
        .createSignedUrl(proof.storage_key, 300);
      proofUrl = data?.signedUrl ?? null;
    }
  }

  const { data: file } = await supabase
    .from("order_files")
    .select("original_filename")
    .eq("order_id", id)
    .eq("role", "artwork")
    .limit(1)
    .maybeSingle();

  return {
    id: order.id,
    status: order.status as OrderStatus,
    totalCents: order.total_cents,
    productSlug: item?.product_id ?? "",
    quantity: item?.quantity ?? 0,
    fileName: file?.original_filename ?? null,
    proofUrl,
  };
}

async function OrderContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await loadOrder(id);

  return (
    <main className="py-16">
      <p className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
        <span className="inline-block size-[9px] bg-accent" />
        Order
      </p>

      {order ? (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            Order {order.id.slice(0, 8)}
            <span className="text-accent">.</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            {order.quantity.toLocaleString()} × {order.productSlug}
            {order.fileName ? ` · ${order.fileName}` : ""} ·{" "}
            {formatPrice(order.totalCents)}
          </p>
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            Order {id.slice(0, 8)}
            <span className="text-accent">.</span>
          </h1>
          <p className="mt-4 max-w-[52ch] text-muted-foreground">
            {order === null && id === "local"
              ? ""
              : "This order was placed without a database connection, so it is not stored. In production this page shows the live production status and payment."}
          </p>
        </>
      )}

      <div className="mt-12 rounded-card border border-border bg-surface p-8">
        <OrderTimeline status={order?.status ?? "awaiting_payment"} />
      </div>

      {(!order || order.status === "awaiting_payment") && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          Payment authorizes the amount on your card but holds the capture
          until you approve the production proof. Approved jobs capture
          immediately; re-quoted jobs capture the lower amount and the rest is
          released automatically.
        </p>
      )}
      {order?.proofUrl && order?.status === "proof_sent" && (
        <p className="mt-8">
          <a
            href={order.proofUrl}
            className="border-l-2 border-accent bg-accent-soft p-4 text-sm underline"
          >
            View your production proof (link valid for 5 minutes)
          </a>
        </p>
      )}
      {order?.status === "proof_sent" && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          Review the proof above. Approve to capture the held payment and start
          production. If you do not respond within a few days, the proof is
          auto-approved.
        </p>
      )}
      <OrderActions
        orderId={id}
        status={order?.status ?? "awaiting_payment"}
      />
    </main>
  );
}

export default async function AccountOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
      <Suspense fallback={<main className="py-16" />}>
        <OrderContent params={params} />
      </Suspense>
    </div>
  );
}
