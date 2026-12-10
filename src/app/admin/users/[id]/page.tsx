import Link from "next/link";
import { notFound } from "next/navigation";
import { adminServiceClient } from "@/modules/admin/service";
import { requireAdmin } from "@/modules/auth/require-admin";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/modules/orders/status";
import { formatPrice } from "@/i18n/format";
import { formatDate } from "@/i18n/format";

export const metadata = { title: "Customer (admin)" };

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

  const fmtDate = (iso: string) => formatDate(iso, "en");

  return (
    <main className="py-8">
      <Link
        href="/admin/users"
        className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground transition-colors hover:text-foreground"
      >
        ← Users
      </Link>
      <h1 className="mt-4 font-display text-4xl font-bold tracking-tight">
        {email ?? profile.id.slice(0, 8)}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-2 text-muted-foreground">
        {profile.full_name && `${profile.full_name} · `}
        <span className="font-label text-xs uppercase tracking-[0.06em]">
          {profile.role}
        </span>{" "}
        · joined {fmtDate(profile.created_at)}
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Orders", value: String(orderCount) },
          { label: "Order value", value: formatPrice(totalCents) },
          { label: "Average order", value: formatPrice(avgCents) },
          { label: "Paid / authorized", value: formatPrice(paidCents) },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-card border border-border bg-surface p-5"
          >
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 font-display text-2xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "First order", value: first ? fmtDate(first.created_at) : "—" },
          { label: "Latest order", value: last ? fmtDate(last.created_at) : "—" },
          { label: "In progress", value: String(open) },
          {
            label: "Statuses",
            value:
              [...byStatus.entries()]
                .map(([s, n]) => `${ORDER_STATUS_LABELS[s as OrderStatus] ?? s} ×${n}`)
                .join(", ") || "—",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-card border border-border bg-surface p-5"
          >
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 text-sm">{card.value}</p>
          </div>
        ))}
      </div>

      {byProduct.size > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-xl font-bold">Products</h2>
          <ul className="mt-3 divide-y divide-border rounded-card border border-border bg-surface">
            {[...byProduct.entries()]
              .sort((a, b) => b[1].cents - a[1].cents)
              .map(([name, s]) => (
                <li key={name} className="flex justify-between gap-4 p-4 text-sm">
                  <span>{name}</span>
                  <span className="text-muted-foreground">
                    ×{s.count} · {formatPrice(s.cents)}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="font-display text-xl font-bold">
          Orders{rows.length > 100 ? " (latest 100)" : ""}
        </h2>
        {rows.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No orders from this account yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
                  <th className="p-4 text-left">Order</th>
                  <th className="p-4 text-left">Placed</th>
                  <th className="p-4 text-left">Status</th>
                  <th className="p-4 text-left">Payment</th>
                  <th className="p-4 text-left">Product</th>
                  <th className="p-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-b border-border last:border-b-0">
                    <td className="p-4">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="font-label text-xs text-accent-ink underline"
                      >
                        {o.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="p-4 font-label text-xs">
                      {formatDate(o.created_at, "en")}
                    </td>
                    <td className="p-4">
                      {ORDER_STATUS_LABELS[o.status] ?? o.status}
                    </td>
                    <td className="p-4 capitalize text-muted-foreground">
                      {o.payment_status.replace("_", " ")}
                    </td>
                    <td className="p-4">{o.product ?? "—"}</td>
                    <td className="p-4 text-right">{formatPrice(o.total_cents)}</td>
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
