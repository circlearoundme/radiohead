import { Suspense } from "react";
import Link from "next/link";
import type { OrderStatus } from "@/modules/orders/status";
import { StatusChip } from "@/components/admin-order-controls";
import { formatPrice } from "@/i18n/format";
import { requireAdmin } from "@/modules/auth/require-admin";
import { formatDate } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";

type OrderRow = {
  id: string;
  status: OrderStatus;
  payment_status: string;
  total_cents: number;
  created_at: string;
  buyer_email: string | null;
  product: string | null;
};

// PostgREST embeds can come back as an object (many-to-one) or wrapped in an
// array depending on the client version -- accept both.
function embedName(v: unknown): string | null {
  if (Array.isArray(v)) {
    return (v[0] as { name?: string } | undefined)?.name ?? null;
  }
  if (v && typeof v === "object") {
    return (v as { name?: string }).name ?? null;
  }
  return null;
}

async function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key);
}

async function OrdersTable({ status, date }: { status: string; date: string }) {
  const { locale, dict } = await getServerDict();
  const supabase = await serviceClient();
  if (!supabase) {
    return (
      <p className="mt-8 max-w-[52ch] text-muted-foreground">
        {dict.admin.orders.dbMissing}
      </p>
    );
  }

  let query = supabase
    .from("orders")
    .select("id, status, payment_status, total_cents, created_at, buyer_id, guest_email, order_items(products(name))")
    .order("created_at", { ascending: false })
    .limit(100);
  if (status) query = query.eq("status", status);
  if (date) query = query.gte("created_at", `${date}T00:00:00`).lt("created_at", `${date}T23:59:59`);

  const { data: orders } = await query;

  type JoinedRow = {
    id: string;
    status: OrderStatus;
    payment_status: string;
    total_cents: number;
    created_at: string;
    buyer_id: string | null;
    guest_email: string | null;
    order_items: { products: unknown }[] | null;
  };
  const rows = (orders ?? []) as unknown as JoinedRow[];

  const emailByBuyer = new Map<string, string | null>();
  await Promise.all(
    [...new Set(rows.map((o) => o.buyer_id).filter((b): b is string => Boolean(b)))].map(
      async (buyerId) => {
        const { data } = await supabase.auth.admin.getUserById(buyerId);
        emailByBuyer.set(buyerId, data?.user?.email ?? null);
      },
    ),
  );

  const withDetails: OrderRow[] = rows.map((o) => ({
    id: o.id,
    status: o.status,
    payment_status: o.payment_status,
    total_cents: o.total_cents,
    created_at: o.created_at,
    buyer_email: o.buyer_id
      ? (emailByBuyer.get(o.buyer_id) ?? null)
      : o.guest_email
        ? `${o.guest_email} (${dict.admin.orders.guest})`
        : null,
    product: embedName(o.order_items?.[0]?.products),
  }));

  if (withDetails.length === 0) {
    return <p className="mt-8 text-muted-foreground">{dict.admin.orders.empty}</p>;
  }

  return (
    <div className="mt-8 overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
            <th className="p-3 text-left sm:p-4">{dict.admin.orders.order}</th>
            <th className="p-3 text-left sm:p-4">{dict.admin.orders.product}</th>
            <th className="p-3 text-left sm:p-4">{dict.admin.orders.customer}</th>
            <th className="p-3 text-left sm:p-4">{dict.admin.orders.status}</th>
            <th className="p-3 text-left sm:p-4">{dict.admin.orders.placed}</th>
            <th className="p-3 text-right sm:p-4">{dict.admin.orders.total}</th>
          </tr>
        </thead>
        <tbody>
          {withDetails.map((o) => (
            <tr key={o.id} className="border-b border-border last:border-b-0">
              <td className="p-3 sm:p-4">
                <Link
                  href={`/admin/orders/${o.id}`}
                  className="font-label text-accent-ink"
                >
                  {o.id.slice(0, 8)}
                </Link>
              </td>
              <td className="p-3 sm:p-4">{o.product ?? "—"}</td>
              <td className="p-3 sm:p-4">{o.buyer_email ?? dict.admin.orders.guest}</td>
              <td className="p-3 sm:p-4">
                <StatusChip status={o.status} />
              </td>
              <td className="p-3 sm:p-4">
                {formatDate(o.created_at, locale)}
              </td>
              <td className="p-3 text-right sm:p-4">{formatPrice(o.total_cents, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function AdminContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; date?: string }>;
}) {
  const { status = "", date = "" } = await searchParams;
  const { dict } = await getServerDict();

  return (
    <main className="py-8">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {dict.admin.nav.orders}<span className="text-accent-ink">.</span>
      </h1>

      <form className="mt-6 grid grid-cols-1 items-end gap-3 sm:flex sm:flex-wrap" method="get">
        <label className="block min-w-0">
          <span className="block font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.admin.orders.status}
          </span>
          <select
            name="status"
            defaultValue={status}
            className="mt-1 w-full border border-border bg-surface px-3 py-2 text-sm sm:w-auto"
          >
            <option value="">{dict.admin.orders.all}</option>
            {(Object.keys(dict.orders.status) as OrderStatus[]).map((value) => (
              <option key={value} value={value}>
                {dict.orders.status[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.admin.orders.date}
          </span>
          <input
            type="date"
            name="date"
            defaultValue={date}
            className="mt-1 w-full border border-border bg-surface px-3 py-2 text-sm sm:w-auto"
          />
        </label>
        <button
          type="submit"
          className="w-full border border-foreground bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors hover:border-accent hover:bg-accent hover:text-[#14120e] sm:w-auto"
        >
          {dict.admin.orders.filter}
        </button>
      </form>

      <OrdersTable status={status} date={date} />
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.orders };
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; date?: string }>;
}) {
  await requireAdmin();
  return (
    <Suspense fallback={<main className="py-16" />}>
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}
