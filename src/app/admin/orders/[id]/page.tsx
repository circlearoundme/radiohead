import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminOrderControls, StatusChip } from "@/components/admin-order-controls";
import {
  DeleteOrderForm,
  DueDateForm,
  InvoiceForm,
  ManualStatusForm,
  TrackingForm,
} from "@/components/admin-forms";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/modules/orders/status";
import { HelpMark } from "@/components/help-mark";
import { formatPrice } from "@/lib/utils";
import { requireAdmin } from "@/modules/auth/require-admin";

// Mirrors DELETABLE_ORDER_STATUSES in modules/admin/actions.ts.
const DELETABLE_STATUSES = new Set([
  "canceled",
  "awaiting_payment",
  "payment_failed",
  "payment_expired",
]);

type FileRow = {
  id: string;
  storage_key: string;
  original_filename: string | null;
  role: string;
  size_bytes: number | null;
  content_type: string | null;
  created_at: string;
};

async function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, key);
}

async function Detail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await serviceClient();
  if (!supabase) {
    return (
      <main className="py-8">
        <p className="max-w-[52ch] text-muted-foreground">
          The database is not configured; order details are unavailable.
        </p>
      </main>
    );
  }

  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, status, payment_status, total_cents, created_at, buyer_id, proof_sent_at, due_date, tracking_number",
    )
    .eq("id", id)
    .maybeSingle();

  const { data: events } = await supabase
    .from("order_events")
    .select("created_at, status, note, actor")
    .eq("order_id", id)
    .order("created_at", { ascending: true })
    .limit(50);
  if (!order) notFound();

  const { data: item } = await supabase
    .from("order_items")
    .select("quantity, specs, unit_price_cents, products(name, slug)")
    .eq("order_id", id)
    .limit(1)
    .maybeSingle();

  // Suppliers registered for the ordered product (migration 0026).
  let suppliers: { id: string; name: string; email: string | null; phone: string | null }[] = [];
  const productSlug = (item?.products as unknown as { slug?: string } | null)?.slug;
  if (productSlug) {
    const { data: productRow } = await supabase
      .from("products")
      .select("id")
      .eq("slug", productSlug)
      .maybeSingle();
    if (productRow) {
      const { data: links } = await supabase
        .from("product_suppliers")
        .select("suppliers(id, name, email, phone)")
        .eq("product_id", productRow.id);
      suppliers = ((links ?? []) as unknown as {
        suppliers: {
          id: string;
          name: string;
          email: string | null;
          phone: string | null;
        }[];
      }[])
        .map((r) => r.suppliers?.[0])
        .filter((sup): sup is NonNullable<typeof sup> => Boolean(sup));
    }
  }

  const { data: files } = await supabase
    .from("order_files")
    .select(
      "id, storage_key, original_filename, role, size_bytes, content_type, created_at",
    )
    .eq("order_id", id)
    .order("created_at", { ascending: true });

  let buyerEmail: string | null = null;
  if (order.buyer_id) {
    const { data } = await supabase.auth.admin.getUserById(order.buyer_id);
    buyerEmail = data?.user?.email ?? null;
  }

  const artworkLinks: { name: string; url: string | null }[] = [];
  for (const f of (files ?? []) as FileRow[]) {
    const { data } = await supabase.storage
      .from("artwork")
      .createSignedUrl(f.storage_key, 300);
    artworkLinks.push({
      name: f.original_filename ?? f.storage_key,
      url: data?.signedUrl ?? null,
    });
  }

  function formatBytes(n: number | null): string {
    if (n === null) return "—";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  const specs = (item?.specs as Record<string, unknown>) ?? {};

  return (
    <main className="py-8">
      <h1 className="font-display text-4xl font-bold tracking-tight">
        Order {order.id.slice(0, 8)}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-2 text-muted-foreground">
        {ORDER_STATUS_LABELS[order.status as OrderStatus]} ·{" "}
        {formatPrice(order.total_cents)} · placed{" "}
        {new Date(order.created_at).toLocaleDateString()}
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold">Customer</h2>
          <p className="mt-2 text-sm">{buyerEmail ?? "Guest order"}</p>
          <h2 className="mt-6 font-display text-xl font-bold">Configuration</h2>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Product</dt>
              <dd>{(item?.products as unknown as { name: string } | null)?.name ?? "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Quantity</dt>
              <dd>{item?.quantity ?? "—"}</dd>
            </div>
            {Object.entries(specs).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-muted-foreground capitalize">{k}</dt>
                <dd className="text-right">{String(v)}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-6 font-display text-xl font-bold">
            Suppliers
            <HelpMark text="Everyone registered to produce this product. Staff pick who takes a given job." />
          </h2>
          {suppliers.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              No suppliers registered for this product yet.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {suppliers.map((sup) => (
                <li key={sup.id} className="flex flex-wrap gap-x-3">
                  <span>{sup.name}</span>
                  {(sup.email || sup.phone) && (
                    <span className="text-muted-foreground">
                      {[sup.email, sup.phone].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold">Files</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {artworkLinks.length === 0 && (
              <li className="text-muted-foreground">No files linked yet.</li>
            )}
            {((files ?? []) as FileRow[]).map((f, i) => (
              <li
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border py-1.5 last:border-b-0"
              >
                <span className="min-w-0 flex-1 basis-48 truncate">
                  <span className="mr-2 inline-block px-1.5 py-0.5 font-label text-[10px] uppercase tracking-[0.06em]">
                    {f.role}
                  </span>
                  {f.original_filename ?? f.storage_key}
                </span>
                <span className="font-label text-xs text-muted-foreground">
                  {formatBytes(f.size_bytes)}
                </span>
                <span className="font-label text-xs text-muted-foreground">
                  {new Date(f.created_at).toLocaleString()}
                </span>
                {artworkLinks[i]?.url ? (
                  <a
                    href={artworkLinks[i].url!}
                    className="shrink-0 font-label text-xs text-accent-ink underline"
                  >
                    download (5 min)
                  </a>
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    unavailable
                  </span>
                )}
              </li>
            ))}
          </ul>
          <h2 className="mt-6 font-display text-xl font-bold">Due date</h2>
          <div className="mt-2">
            <DueDateForm orderId={order.id} dueDate={order.due_date ?? null} />
          </div>
          <h2 className="mt-6 font-display text-xl font-bold">Tracking</h2>
          <div className="mt-2">
            <TrackingForm
              orderId={order.id}
              trackingNumber={order.tracking_number ?? null}
            />
          </div>
          {order.status === "awaiting_payment" && (
            <section className="mt-6 border-t border-border pt-6">
              <h2 className="font-display text-xl font-bold">Invoice instead</h2>
              <p className="mt-1 max-w-[52ch] text-xs text-muted-foreground">
                For B2B customers: email a Stripe invoice with 14-day terms.
                They pay on Stripe&apos;s page (card or SEPA); reminders are
                automatic. Card checkout is disabled for the order afterwards.
              </p>
              <div className="mt-3">
                <InvoiceForm orderId={order.id} />
              </div>
            </section>
          )}

          <h2 className="mt-6 font-display text-xl font-bold">Set status</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Manual override — any status, any direction. The change and the actor
            are logged in the history below.
          </p>
          <div className="mt-2">
            <ManualStatusForm orderId={order.id} status={order.status as string} />
          </div>
          <h2 className="mt-6 font-display text-xl font-bold">Proof</h2>
          <AdminOrderControls orderId={order.id} status={order.status} />

          {DELETABLE_STATUSES.has(order.status as string) && (
            <section className="mt-8 border-t border-border pt-6">
              <h2 className="font-display text-xl font-bold">Danger zone</h2>
              <p className="mt-1 max-w-[52ch] text-xs text-muted-foreground">
                Canceled or never-paid order: it can be deleted together with
                its uploaded files. Paid orders are kept for accounting.
              </p>
              <div className="mt-3">
                <DeleteOrderForm orderId={order.id} />
              </div>
            </section>
          )}

          <h2 className="mt-8 font-display text-xl font-bold">History</h2>
          <ol className="mt-3 space-y-2">
            {((events ?? []) as {
              created_at: string;
              status: string;
              note: string | null;
              actor: string | null;
            }[]).map((e) => (
              <li key={e.created_at} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="font-label text-xs text-muted-foreground">
                  {new Date(e.created_at).toLocaleString()}
                </span>
                <StatusChip status={e.status} />
                {e.note && <span className="text-muted-foreground">{e.note}</span>}
                {e.actor && (
                  <span className="font-label text-[11px] text-muted-foreground">
                    actor {e.actor.slice(0, 8)}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  return (
    <Suspense fallback={<main className="py-16" />}>
      <Detail params={params} />
    </Suspense>
  );
}
