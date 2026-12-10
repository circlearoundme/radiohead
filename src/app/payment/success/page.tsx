import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { getServerDict } from "@/i18n/server";
import { formatPrice } from "@/i18n/format";
import { OrderTimeline } from "@/components/order-timeline";
import { secretMatches } from "@/lib/secret-compare";
import { readOrderTokenCookie } from "@/modules/orders/order-token";
import { StripTokenParam } from "@/components/strip-token-param";
import { supabaseServiceClient } from "@/lib/supabase/service";
import type { OrderStatus } from "@/modules/orders/status";

export const metadata = {
  robots: { index: false, follow: false },
  title: "Payment received",
};

async function loadOrder(orderId: string, urlToken: string | undefined) {
  const supabase = await supabaseServiceClient();
  if (!supabase) return null;
  // Stripe's return URL no longer carries `?t=`: this browser started the
  // checkout, so the httpOnly order cookie is already here.
  const token = urlToken || (await readOrderTokenCookie(orderId));

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, total_cents, access_token, buyer_id")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return null;

  // Same rule as the tracking page: the token, or the signed-in buyer.
  if (token && secretMatches(token, order.access_token)) {
    return { order, signedInBuyer: false };
  }
  const { getSupabaseServerClient } = await import("@/lib/supabase/server");
  const userClient = await getSupabaseServerClient();
  const { data: auth } = userClient ? await userClient.auth.getUser() : { data: { user: null } };
  if (auth?.user && order.buyer_id && auth.user.id === order.buyer_id) {
    return { order, signedInBuyer: true };
  }
  return null;
}

export default async function PaymentSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; t?: string }>;
}) {
  const { order: orderId, t } = await searchParams;
  const { locale, dict } = await getServerDict();
  const loaded = orderId ? await loadOrder(orderId, t) : null;

  const order = loaded?.order as
    | { id: string; status: OrderStatus; total_cents: number; access_token: string }
    | undefined;
  const signedInBuyer = loaded?.signedInBuyer ?? false;
  // No token in the link: the cookie carries the capability, and a token in an
  // href is a token in the page source.
  const trackHref = order
    ? signedInBuyer
      ? `/account/orders/${order.id}`
      : `/orders/${order.id}`
    : null;

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      {t ? <StripTokenParam /> : null}
      <main className="py-16">
        <p className="flex items-center gap-2.5 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
          <span className="inline-block size-[9px] bg-accent" />
          {dict.paymentSuccess.kicker}
        </p>
        <h1 className="mt-4 max-w-[16ch] font-display text-5xl font-bold tracking-tight">
          {dict.paymentSuccess.title}
          <span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-6 max-w-[52ch] text-lg text-muted-foreground">
          {dict.paymentSuccess.body}
        </p>

        {order && (
          <div className="mt-12 rounded-card border border-border bg-surface p-8">
            <p className="font-display text-xl font-bold">
              {dict.paymentSuccess.orderLabel} {order.id.slice(0, 8)}
            </p>
            <p className="mt-1 text-muted-foreground">
              {formatPrice(order.total_cents, locale)} · {dict.paymentSuccess.heldNote}
            </p>
            <div className="mt-6">
              <OrderTimeline status={order.status} />
            </div>
          </div>
        )}

        <div className="mt-10 flex flex-wrap gap-4">
          {trackHref && (
            <Link
              href={trackHref}
              className="border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on"
            >
              {dict.paymentSuccess.trackOrder}
            </Link>
          )}
          {!signedInBuyer && (
            <>
              <Link
                href={`/signup?next=${trackHref ? trackHref : "/account"}`}
                className="border border-foreground px-6 py-3 font-semibold transition-colors duration-300 hover:border-accent hover:text-accent-ink"
              >
                {dict.paymentSuccess.createAccount}
              </Link>
              <Link
                href="/login"
                className="flex min-h-11 items-center px-2 font-semibold text-muted-foreground transition-colors duration-300 hover:text-foreground"
              >
                {dict.paymentSuccess.signIn}
              </Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
