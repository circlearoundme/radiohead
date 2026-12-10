import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { formatPrice } from "@/i18n/format";
import type { OrderStatus } from "@/modules/orders/status";
import { getServerDict } from "@/i18n/server";
import { LocalOrdersList } from "@/components/local-orders";
import { LogoutButton } from "@/components/logout-button";
import type { Dict } from "@/i18n/en";
import type { Locale } from "@/i18n";
import { formatDate } from "@/i18n/format";


async function OrdersList({ locale, dict }: { locale: Locale; dict: Dict }) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return (
      <main className="py-16">
        <LocalOrdersList />
      </main>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="py-16">
        <p className="text-muted-foreground">{dict.orders.signToSee}</p>
      </main>
    );
  }

  const { data: orders } = await supabase
    .from("orders")
    .select("id, status, total_cents, created_at")
    .eq("buyer_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <main className="py-16">
      <p className="flex items-center gap-2.5 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
        <span className="inline-block size-[9px] bg-accent" />
        {dict.header.account}
      </p>
      <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
        {dict.orders.yourOrders}
      </h1>
      <div className="mt-4">
        <LogoutButton />
      </div>

      <div className="mt-10">
        {orders && orders.length > 0 ? (
          <div className="rounded-card border border-border bg-surface">
            {orders.map((o) => (
              <Link
                key={o.id}
                href={`/account/orders/${o.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border p-5 transition-[background-color] duration-300 last:border-b-0 hover:bg-accent-soft/40 sm:grid-cols-[1fr_12rem_8rem_8rem]"
              >
                <span className="font-label text-sm">{o.id.slice(0, 8)}</span>
                <span className="hidden text-sm text-muted-foreground sm:block">
                  {formatDate(o.created_at, locale)}
                </span>
                <span className="hidden text-sm sm:block">
                  {dict.orders.status[o.status as OrderStatus]}
                </span>
                <span className="text-right font-medium">
                  {formatPrice(o.total_cents, locale)}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-card border border-border bg-surface p-8">
            <h2 className="font-display text-2xl font-bold">
              {dict.orders.noOrders}
            </h2>
            <Link
              href="/order"
              className="mt-6 inline-block border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e]"
            >
              {dict.landing.ctaPrimary}
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default async function AccountOrdersPage() {
  const { locale, dict } = await getServerDict();
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <Suspense fallback={<main className="py-16" />}>
        <OrdersList locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}
