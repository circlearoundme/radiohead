import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { OrderTimeline } from "@/components/order-timeline";
import { OrderActions } from "@/components/order-actions";
import type { OrderStatus } from "@/modules/orders/status";
import { getServerDict } from "@/i18n/server";
import { LocalOrderDetail } from "@/components/local-orders";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { resolveOrderToken } from "@/modules/orders/order-token";
import { StripTokenParam } from "@/components/strip-token-param";
import { secretMatches } from "@/lib/secret-compare";
import { supabaseServiceClient } from "@/lib/supabase/service";
import type { Dict } from "@/i18n/en";
import type { Locale } from "@/i18n";
import { formatNumber, formatPrice, interpolate } from "@/i18n/format";

export const metadata = {
  // Private pages carry no SEO value and must stay out of indexes.
  robots: { index: false, follow: false },
};

type OrderData = {
  id: string;
  status: OrderStatus;
  totalCents: number;
  productSlug: string;
  quantity: number;
  trackingNumber: string | null;
  accessToken: string;
  buyerId: string | null;
};

async function loadOrder(id: string): Promise<OrderData | null> {
  const supabase = await supabaseServiceClient();
  if (!supabase) return null;

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, total_cents, tracking_number, access_token, buyer_id")
    .eq("id", id)
    .maybeSingle();
  if (!order) return null;

  const { data: item } = await supabase
    .from("order_items")
    .select("quantity, products(slug)")
    .eq("order_id", id)
    .limit(1)
    .maybeSingle();

  return {
    id: order.id,
    status: order.status as OrderStatus,
    totalCents: order.total_cents,
    productSlug:
      (item?.products as unknown as { slug: string } | null)?.slug ?? "",
    quantity: item?.quantity ?? 0,
    trackingNumber: order.tracking_number ?? null,
    accessToken: order.access_token,
    buyerId: order.buyer_id ?? null,
  };
}

// The order UUID leaks into emails, logs and referrers, so the UUID alone
// must not grant read access: signed-in buyers see their own orders, and
// everyone else needs the per-order access token from the tracking link.
async function canViewOrder(order: OrderData, token: string | undefined) {
  if (token && secretMatches(token, order.accessToken)) return true;
  if (order.buyerId) {
    const { getSupabaseServerClient } = await import("@/lib/supabase/server");
    try {
      const userClient = await getSupabaseServerClient();
      const user = userClient ? await userClient.auth.getUser() : null;
      if (user?.data.user?.id === order.buyerId) return true;
    } catch (error) {
      // An auth outage is "not signed in", not "this order page crashed".
      console.error("order access check failed", error);
    }
  }
  return false;
}

async function OrderContent({
  params,
  searchParams,
  locale,
  dict,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string; t?: string }>;
  locale: Locale;
  dict: Dict;
}) {
  const { id } = await params;
  const { paid, t } = await searchParams;
  // Prefer the URL token (an email link, possibly on another device) and fall
  // back to the httpOnly cookie: the middleware stamps it from a link before
  // redirecting, and the order action sets it when the order is placed.
  const token = await resolveOrderToken(id, t);
  const loaded = await loadOrder(id);
  // Unauthorized visitors get the same "not found" as a missing order --
  // no signal that the id exists.
  const order = loaded && (await canViewOrder(loaded, token)) ? loaded : null;

  return (
    <main className="py-16">
      <p className="flex items-center gap-2.5 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        <span className="inline-block size-[9px] bg-accent" />
        {dict.orders.order}
      </p>

      {paid === "1" && (
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          {dict.orders.paymentReceived}
        </p>
      )}

      {order ? (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            {interpolate(dict.orders.orderHeading, { id: order.id.slice(0, 8) })}
            <span className="text-accent-ink">.</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            {formatNumber(order.quantity, locale)} × {order.productSlug} ·{" "}
            {formatPrice(order.totalCents, locale)}
          </p>
          <div className="mt-12 rounded-card border border-border bg-surface p-8">
            <OrderTimeline status={order.status} />
          </div>
          {order.trackingNumber && (
            <p className="mt-6 border-l-2 border-accent bg-accent-soft p-4 text-sm">
              {dict.orders.tracking}{" "}
              <span className="font-label">{order.trackingNumber}</span>
            </p>
          )}
          <OrderActions orderId={order.id} status={order.status} token={token} />
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
            {interpolate(dict.orders.orderHeading, { id: id.slice(0, 8) })}
            <span className="text-accent-ink">.</span>
          </h1>
          {isSupabaseConfigured() ? (
            <p className="mt-4 max-w-[52ch] text-muted-foreground">
              {dict.orders.notStored}
            </p>
          ) : (
            <LocalOrderDetail id={id} />
          )}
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
  searchParams: Promise<{ paid?: string; t?: string }>;
}) {
  const { locale, dict } = await getServerDict();
  const { t } = await searchParams;
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      {t ? <StripTokenParam /> : null}
      <Suspense fallback={<main className="py-16" />}>
        <OrderContent
          params={params}
          searchParams={searchParams}
          locale={locale}
          dict={dict}
        />
      </Suspense>
    </div>
  );
}
