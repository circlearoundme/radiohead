import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { OrderTimeline } from "@/components/order-timeline";
import { OrderActions } from "@/components/order-actions";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/modules/orders/status";
import { formatPrice } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";
import { LocalOrderDetail } from "@/components/local-orders";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Dict } from "@/i18n/en";
import type { Locale } from "@/i18n";
import { formatNumber } from "@/i18n/format";


type OrderData = {
  id: string;
  status: OrderStatus;
  totalCents: number;
  productSlug: string;
  quantity: number;
  fileName: string | null;
  proofUrl: string | null;
  trackingNumber: string | null;
};

async function loadOrder(id: string): Promise<OrderData | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, total_cents, tracking_number")
    .eq("id", id)
    .maybeSingle();
  if (!order) return null;

  const { data: item } = await supabase
    .from("order_items")
    .select("quantity, products(slug)")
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
    productSlug:
      (item?.products as unknown as { slug: string } | null)?.slug ?? "",
    quantity: item?.quantity ?? 0,
    fileName: file?.original_filename ?? null,
    proofUrl,
    trackingNumber: order.tracking_number ?? null,
  };
}

async function OrderContent({
  params,
  locale,
  dict,
}: {
  params: Promise<{ id: string }>;
  locale: Locale;
  dict: Dict;
}) {
  const { id } = await params;
  const order = await loadOrder(id);

  return (
    <main className="py-16">
      <p className="flex items-center gap-2.5 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        <span className="inline-block size-[9px] bg-accent" />
        {dict.orders.order}
      </p>

      {order ? (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            Order {order.id.slice(0, 8)}
            <span className="text-accent-ink">.</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            {formatNumber(order.quantity, locale)} × {order.productSlug}
            {order.fileName ? ` · ${order.fileName}` : ""} ·{" "}
            {formatPrice(order.totalCents, locale)}
          </p>
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            Order {id.slice(0, 8)}
            <span className="text-accent-ink">.</span>
          </h1>
          {order === null && id === "local" ? null : isSupabaseConfigured() ? (
            <p className="mt-4 max-w-[52ch] text-muted-foreground">
              {dict.orders.notStored}
            </p>
          ) : (
            <LocalOrderDetail id={id} />
          )}
        </>
      )}

      <div className="mt-12 rounded-card border border-border bg-surface p-8">
        <OrderTimeline status={order?.status ?? "awaiting_payment"} />
      </div>

      {order?.trackingNumber && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          {dict.orders.tracking}{" "}
          <span className="font-label">{order.trackingNumber}</span>
        </p>
      )}
      {(!order || order.status === "awaiting_payment") && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          {dict.orders.holdNote}
        </p>
      )}
      {order?.proofUrl && order?.status === "proof_sent" && (
        <p className="mt-8">
          <a
            href={order.proofUrl}
            className="border-l-2 border-accent bg-accent-soft p-4 text-sm underline"
          >
            {dict.orders.proofLink}
          </a>
        </p>
      )}
      {order?.status === "proof_sent" && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          {dict.orders.proofNote}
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
  const { locale, dict } = await getServerDict();
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <Suspense fallback={<main className="py-16" />}>
        <OrderContent params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}
