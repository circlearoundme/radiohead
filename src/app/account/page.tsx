import { Suspense } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/utils";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/modules/orders/status";

async function AccountContent() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">
          Accounts are not configured<span className="text-accent">.</span>
        </h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          Set the Supabase environment variables to enable accounts and order
          history.
        </p>
      </main>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="py-16">
        <p className="text-muted-foreground">
          You need to sign in to see your orders.
        </p>
      </main>
    );
  }

  const { data: orders } = await supabase
    .from("orders")
    .select("id, status, total_cents, payment_status, created_at")
    .eq("buyer_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <main className="py-16">
      <p className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
        <span className="inline-block size-[9px] bg-accent" />
        Account
      </p>
      <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
        Your orders<span className="text-accent">.</span>
      </h1>
      <p className="mt-2 text-muted-foreground">{user.email}</p>

      <div className="mt-12">
        {orders && orders.length > 0 ? (
          <div className="rounded-card border border-border bg-surface">
            {orders.map((o) => (
              <Link
                key={o.id}
                href={`/orders/${o.id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border p-5 transition-all duration-300 last:border-b-0 hover:bg-accent-soft/40 sm:grid-cols-[1fr_12rem_8rem_8rem]"
              >
                <span className="font-mono text-sm">
                  {o.id.slice(0, 8)}
                </span>
                <span className="hidden text-sm text-muted-foreground sm:block">
                  {new Date(o.created_at).toLocaleDateString()}
                </span>
                <span className="hidden text-sm sm:block">
                  {ORDER_STATUS_LABELS[o.status as OrderStatus]}
                </span>
                <span className="text-right font-medium">
                  {formatPrice(o.total_cents)}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-card border border-border bg-surface p-8">
            <h2 className="font-display text-2xl font-bold">No orders yet</h2>
            <p className="mt-1 text-muted-foreground">
              Your first print job will appear here with its live production
              status.
            </p>
            <Link
              href="/order"
              className="mt-6 inline-block border border-transparent bg-foreground px-6 py-3 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-white"
            >
              Configure a print job
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
      <Suspense fallback={<main className="py-16" />}>
        <AccountContent />
      </Suspense>
    </div>
  );
}
