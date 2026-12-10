import Link from "next/link";
import { notFound } from "next/navigation";
import { adminServiceClient } from "@/modules/admin/service";
import { requireAdmin } from "@/modules/auth/require-admin";
import type { OrderStatus } from "@/modules/orders/status";
import { formatPrice } from "@/i18n/format";
import { formatDate } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";
import { interpolate } from "@/i18n/format";

type OrderRow = {
  id: string;
  status: OrderStatus;
  payment_status: string;
  total_cents: number;
  created_at: string;
  product: string | null;
};

export default async function AdminCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { locale, dict } = await getServerDict();
  const supabase = await adminServiceClient();
  if (!supabase) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!profile) notFound();

  const { data: user } = await supabase.auth.admin.getUserById(id);
  const email = user?.user?.email ?? null;

  const { data: orders } = await supabase
    .from("orders")
    .select(
      "id, status, payment_status, total_cents, created_at, order_items(products(name))",
    )
    .eq("buyer_id", id)
    .order("created_at", { ascending: false })
    .limit(100);

  const rows = (orders ?? []).map((o) => ({
    id: o.id,
    status: o.status as OrderStatus,
    payment_status: o.payment_status as string,
    total_cents: o.total_cents,
    created_at: o.created_at,
    product:
      (
        o.order_items as unknown as (
          | { products: unknown }
          | { products: { name: string }[] }
        )[]
      )?.[0] &&
      (
        o.order_items as unknown as { products: { name: string }[] }[]
      )[0]?.products?.[0]?.name
        ? (
            (
              o.order_items as unknown as { products: { name: string }[] }[]
            )[0].products[0] as { name: string }
          ).name
        : null,
  })) as OrderRow[];

  // Statistics.
  const orderCount = rows.length;
  const totalCents = rows.reduce((sum, o) => sum + (o.total_cents ?? 0), 0);
  const paidCents = rows
    .filter((o) => o.payment_status === "paid" || o.payment_status === "authorized")
    .reduce((sum, o) => sum + (o.total_cents ?? 0), 0);
  const avgCents = orderCount > 0 ? Math.round(totalCents / orderCount) : 0;
  const first = rows.length > 0 ? rows[rows.length - 1] : null;
  const last = rows.length > 0 ? rows[0] : null;
  const open = rows.filter((o) =>
    ["awaiting_payment", "paid_on_hold", "proof_sent", "received", "prepress_check", "proof_approval", "printing"].includes(
      o.status,
    ),
  ).length;

  const byStatus = new Map<string, number>();
  for (const o of rows) byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);

  const byProduct = new Map<string, { count: number; cents: number }>();
  for (const o of rows) {
    const name = o.product ?? "Other";
    const prev = byProduct.get(name) ?? { count: 0, cents: 0 };
    byProduct.set(name, { count: prev.count + 1, cents: prev.cents + o.total_cents });
  }

  const fmtDate = (iso: string) => formatDate(iso, locale);

  return (
    <main className="py-8">
      <Link
        href="/admin/users"
        className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground transition-colors hover:text-foreground"
      >
        {dict.admin.customer.back}
      </Link>

      <h1 className="mt-4 break-words font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {email ?? profile.id.slice(0, 8)}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-2 break-words text-muted-foreground">
        {profile.full_name && `${profile.full_name} · `}
        <span className="font-label text-xs uppercase tracking-[0.06em]">
          {profile.role}
        </span>{" "}
        · {interpolate(dict.admin.customer.joined, { date: fmtDate(profile.created_at) })}
      </p>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: dict.admin.common.orders, value: String(orderCount) },
          { label: dict.admin.common.orderValue, value: formatPrice(totalCents, locale) },
          { label: dict.admin.common.averageOrder, value: formatPrice(avgCents, locale) },
          { label: dict.admin.common.paid, value: formatPrice(paidCents, locale) },
        ].map((card) => (
          <div
            key={card.label}
            className="min-w-0 rounded-card border border-border bg-surface p-4 sm:p-5"
          >
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 break-words font-display text-xl font-bold sm:text-2xl">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: dict.admin.common.firstOrder, value: first ? fmtDate(first.created_at) : "—" },
          { label: dict.admin.common.latestOrder, value: last ? fmtDate(last.created_at) : "—" },
          { label: dict.admin.common.inProgress, value: String(open) },
          {
            label: dict.admin.common.statuses,
            value:
              [...byStatus.entries()]
                .map(
                  ([s, n]) =>
                    `${dict.orders.status[s as OrderStatus] ?? s} ×${n}`,
                )
                .join(", ") || "—",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="min-w-0 rounded-card border border-border bg-surface p-4 sm:p-5"
          >
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 break-words text-sm">{card.value}</p>
          </div>
        ))}
      </div>

      {byProduct.size > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-xl font-bold">{dict.admin.common.products}</h2>
          <ul className="mt-3 divide-y divide-border rounded-card border border-border bg-surface">
            {[...byProduct.entries()]
              .sort((a, b) => b[1].cents - a[1].cents)
              .map(([name, s]) => (
                <li key={name} className="flex justify-between gap-4 p-4 text-sm">
                  <span>{name}</span>
                  <span className="text-muted-foreground">
                    ×{s.count} · {formatPrice(s.cents, locale)}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="font-display text-xl font-bold">
          {rows.length > 100 ? dict.admin.customer.latest100 : dict.admin.common.orders}
        </h2>
        {rows.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {dict.admin.customer.noOrders}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
                  <th className="p-3 text-left sm:p-4">{dict.admin.orders.order}</th>
                  <th className="p-3 text-left sm:p-4">{dict.admin.orders.placed}</th>
                  <th className="p-3 text-left sm:p-4">{dict.admin.orders.status}</th>
                  <th className="p-3 text-left sm:p-4">{dict.admin.orders.payment}</th>
                  <th className="p-3 text-left sm:p-4">{dict.admin.orders.product}</th>
                  <th className="p-3 text-right sm:p-4">{dict.admin.orders.total}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-b border-border last:border-b-0">
                    <td className="p-3 sm:p-4">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="font-label text-xs text-accent-ink underline"
                      >
                        {o.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="p-3 font-label text-xs sm:p-4">
                      {formatDate(o.created_at, locale)}
                    </td>
                    <td className="p-3 sm:p-4">
                      {dict.orders.status[o.status] ?? o.status}
                    </td>
                    <td className="p-3 capitalize text-muted-foreground sm:p-4">
                      {o.payment_status.replace("_", " ")}
                    </td>
                    <td className="p-3 sm:p-4">{o.product ?? "—"}</td>
                    <td className="p-3 text-right sm:p-4">{formatPrice(o.total_cents, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { dict } = await getServerDict();
  return { title: `${dict.admin.users.account} ${id.slice(0, 8)}` };
}
