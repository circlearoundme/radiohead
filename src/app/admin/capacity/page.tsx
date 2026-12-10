import Link from "next/link";
import { adminServiceClient } from "@/modules/admin/service";
import { StatusChip } from "@/components/admin-order-controls";
import { formatPrice } from "@/i18n/format";
import { requireAdmin } from "@/modules/auth/require-admin";
import { formatDate } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";
import { interpolate } from "@/i18n/format";
import type { Dict } from "@/i18n/en";
import type { Locale } from "@/i18n";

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

// Hoisted out of the page component: creating components during render
// breaks react-hooks/static-components and remounts on every render. The
// dictionary and locale come in as props for the same reason -- the queue is
// pure presentation, so the page resolves the language once.
function Queue({
  title,
  rows,
  tone,
  dict,
  locale,
}: {
  title: string;
  rows: Row[];
  tone: string;
  dict: Dict;
  locale: Locale;
}) {
  return (
    <section className="rounded-card border border-border bg-surface p-4 sm:p-6">
      <h2 className="flex items-baseline gap-3 font-display text-xl font-bold">
        {title}
        <span className={`font-label text-sm ${tone}`}>{rows.length}</span>
      </h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{dict.admin.capacity.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {rows.map((o) => (
            <li key={o.id} className="flex flex-wrap items-baseline gap-x-3 py-3 text-sm">
              <Link href={`/admin/orders/${o.id}`} className="font-label text-accent-ink">
                {o.id.slice(0, 8)}
              </Link>
              <StatusChip status={o.status} />
              <span className="min-w-0 break-words font-medium">
                {o.order_items?.[0]?.quantity ?? "?"} × {embedName(o.order_items?.[0]?.products) ?? "?"}
              </span>
              <span className="text-muted-foreground">{formatPrice(o.total_cents, locale)}</span>
              <span className="ml-auto font-label text-xs text-muted-foreground">
                {o.due_date
                  ? interpolate(dict.admin.capacity.due, { date: formatDate(o.due_date, locale) })
                  : dict.admin.capacity.noDueDate}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const ACTIVE_STATUSES = [
  "paid_on_hold",
  "proof_sent",
  "proof_approved",
  "prepress_check",
  "printing",
  "ready",
] as const;

type Row = {
  id: string;
  status: string;
  total_cents: number;
  due_date: string | null;
  created_at: string;
  guest_email: string | null;
  order_items: { products: unknown; quantity: number }[] | null;
};

export default async function AdminCapacityPage() {
  await requireAdmin();
  const { locale, dict } = await getServerDict();
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{dict.admin.nav.capacity}</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {dict.admin.capacity.dbMissing}
        </p>
      </main>
    );
  }

  const { data: orders } = await supabase
    .from("orders")
    .select("id, status, total_cents, due_date, created_at, guest_email, order_items(products(name), quantity)")
    .in("status", [...ACTIVE_STATUSES])
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(200);

  const rows = (orders ?? []) as unknown as Row[];
  const overdue = rows.filter((o) => o.due_date && o.due_date < new Date().toISOString().slice(0, 10));
  const today = rows.filter(
    (o) => o.due_date === new Date().toISOString().slice(0, 10),
  );
  const upcoming = rows.filter(
    (o) => !o.due_date || o.due_date > new Date().toISOString().slice(0, 10),
  );

  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{dict.admin.nav.capacity}</h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {dict.admin.capacity.intro}
      </p>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        <Queue
          title={dict.admin.capacity.overdue}
          rows={overdue}
          tone="text-danger"
          dict={dict}
          locale={locale}
        />
        <Queue
          title={dict.admin.capacity.dueToday}
          rows={today}
          tone="text-warning"
          dict={dict}
          locale={locale}
        />
        <Queue
          title={dict.admin.capacity.upcoming}
          rows={upcoming}
          tone="text-success"
          dict={dict}
          locale={locale}
        />
      </div>
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.capacity };
}
