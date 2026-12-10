import { adminServiceClient } from "@/modules/admin/service";
import { requireAdmin } from "@/modules/auth/require-admin";
import type { OrderStatus } from "@/modules/orders/status";
import { formatDayMonth, formatPrice } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";
import { interpolate } from "@/i18n/format";

type OrderRow = {
  id: string;
  status: OrderStatus;
  payment_status: string;
  total_cents: number;
  created_at: string;
  buyer_id: string | null;
  guest_email: string | null;
  product: string | null;
};

const IN_PROGRESS: OrderStatus[] = [
  "awaiting_payment",
  "paid_on_hold",
  "proof_sent",
  "received",
  "prepress_check",
  "proof_approval",
  "printing",
];

export default async function AdminStatsPage() {
  await requireAdmin();
  const { locale, dict } = await getServerDict();
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {dict.admin.nav.stats}
        </h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {dict.admin.stats.dbMissing}
        </p>
      </main>
    );
  }

  const { data: orders } = await supabase
    .from("orders")
    .select(
      "id, status, payment_status, total_cents, created_at, buyer_id, guest_email, order_items(products(name))",
    )
    .order("created_at", { ascending: false })
    .limit(1000);

  const rows = (orders ?? []).map((o) => {
    const items = o.order_items as unknown as
      | { products: { name: string }[] | { name: string } }[]
      | null;
    const embedded = items?.[0]?.products;
    const product = Array.isArray(embedded)
      ? (embedded[0] as { name: string } | undefined)?.name ?? null
      : (embedded as { name?: string } | null)?.name ?? null;
    return {
      id: o.id,
      status: o.status as OrderStatus,
      payment_status: o.payment_status as string,
      total_cents: o.total_cents,
      created_at: o.created_at,
      buyer_id: o.buyer_id,
      guest_email: o.guest_email,
      product,
    };
  }) as OrderRow[];

  const { count: accountCount } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true });

  // Revenue.
  const totalCents = rows.reduce((s, o) => s + o.total_cents, 0);
  const paidCents = rows
    .filter((o) => o.payment_status === "paid" || o.payment_status === "authorized")
    .reduce((s, o) => s + o.total_cents, 0);

  const now = new Date();
  const monthKey = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const thisMonth = rows.filter(
    (o) => monthKey(new Date(o.created_at)) === monthKey(now),
  );
  const lastMonthDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
  );
  const lastMonth = rows.filter(
    (o) => monthKey(new Date(o.created_at)) === monthKey(lastMonthDate),
  );
  const thisMonthCents = thisMonth.reduce((s, o) => s + o.total_cents, 0);
  const lastMonthCents = lastMonth.reduce((s, o) => s + o.total_cents, 0);

  // Status breakdown.
  const byStatus = new Map<string, number>();
  for (const o of rows) byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);
  const inProgress = rows.filter((o) => IN_PROGRESS.includes(o.status)).length;

  // Customers.
  const buyersWithAccount = new Set(rows.filter((o) => o.buyer_id).map((o) => o.buyer_id));
  const guestOrders = rows.filter((o) => !o.buyer_id).length;

  // Products.
  const byProduct = new Map<string, { count: number; cents: number }>();
  for (const o of rows) {
    const name = o.product ?? "Other";
    const prev = byProduct.get(name) ?? { count: 0, cents: 0 };
    byProduct.set(name, { count: prev.count + 1, cents: prev.cents + o.total_cents });
  }
  const topProducts = [...byProduct.entries()].sort((a, b) => b[1].cents - a[1].cents);

  // 14-day volume for the sparkline.
  const days: { label: string; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    days.push({
      label: formatDayMonth(d, locale),
      count: rows.filter((o) => o.created_at.slice(0, 10) === key).length,
    });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.count));

  const cards = [
    { label: dict.admin.common.orders, value: String(rows.length) },
    { label: dict.admin.common.orderValue, value: formatPrice(totalCents, locale) },
    { label: dict.admin.common.paid, value: formatPrice(paidCents, locale) },
    { label: dict.admin.stats.thisMonth, value: formatPrice(thisMonthCents, locale) },
  ];

  const cards2 = [
    { label: dict.admin.stats.lastMonth, value: formatPrice(lastMonthCents, locale) },
    {
      label: dict.admin.common.averageOrder,
      value: rows.length > 0 ? formatPrice(Math.round(totalCents / rows.length), locale) : "—",
    },
    { label: dict.admin.common.inProgress, value: String(inProgress) },
    {
      label: dict.admin.stats.accounts,
      value: interpolate(dict.admin.stats.accountsValue, {
        accounts: accountCount ?? 0,
        ordered: buyersWithAccount.size,
      }),
    },
  ];

  return (
    <main className="py-8">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {dict.admin.nav.stats}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {interpolate(dict.admin.stats.intro, {
          orders: rows.length,
          guests: guestOrders,
        })}{" "}
        {/* The list is capped at 1,000 rows, so the numbers are a window, not the
            whole history -- said out loud instead of silently truncated. */}
        {rows.length >= 1000 && dict.admin.stats.capped}
      </p>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card, i) => (
          <div
            key={card.label}
            className="animate-fade-up min-w-0 rounded-card border border-border bg-surface p-4 motion-safe:[animation-delay:calc(var(--i)*60ms)] sm:p-5"
            style={{ "--i": i } as React.CSSProperties}
          >
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 break-words font-display text-xl font-bold sm:text-2xl">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards2.map((card, i) => (
          <div
            key={card.label}
            className="animate-fade-up min-w-0 rounded-card border border-border bg-surface p-4 motion-safe:[animation-delay:calc(var(--i)*60ms+120ms)] sm:p-5"
            style={{ "--i": i } as React.CSSProperties}
          >
            <p className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 break-words font-display text-xl font-bold sm:text-2xl">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="rounded-card border border-border bg-surface p-4 sm:p-6">
          <h2 className="font-display text-xl font-bold">{dict.admin.stats.last14}</h2>
          <div className="mt-6 flex h-32 items-end gap-2" aria-hidden>
            {days.map((d) => (
              <div key={d.label} className="flex-1">
                <div
                  className="w-full bg-accent/80 transition-colors duration-300 hover:bg-accent"
                  style={{ height: `${Math.max(4, (d.count / maxDay) * 100)}%` }}
                  title={`${d.label}: ${d.count}`}
                />
              </div>
            ))}
          </div>
          <p className="mt-3 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {interpolate(dict.admin.stats.peak, {
              from: days[0].label,
              to: days[days.length - 1].label,
              peak: maxDay,
            })}
          </p>
        </section>

        <section className="rounded-card border border-border bg-surface p-4 sm:p-6">
          <h2 className="font-display text-xl font-bold">{dict.admin.stats.byStatus}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {[...byStatus.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([status, count]) => {
                const share = rows.length > 0 ? (count / rows.length) * 100 : 0;
                return (
                  <li key={status}>
                    <div className="flex justify-between gap-4">
                      <span className="min-w-0 break-words">
                        {dict.orders.status[status as OrderStatus] ?? status}
                      </span>
                      <span className="text-muted-foreground">×{count}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full bg-muted">
                      <div
                        className="h-full bg-accent transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </li>
                );
              })}
          </ul>
        </section>
      </div>

      <section className="mt-10 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">{dict.admin.common.products}</h2>
        {topProducts.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{dict.admin.common.noOrders}</p>
        ) : (
          <ul className="mt-4 divide-y divide-border text-sm">
            {topProducts.map(([name, s]) => (
              <li key={name} className="flex justify-between gap-4 py-3">
                <span className="min-w-0 break-words">{name}</span>
                <span className="text-muted-foreground">
                  ×{s.count} · {formatPrice(s.cents, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.stats };
}
