import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminOrderControls, StatusChip } from "@/components/admin-order-controls";
import { DueDateForm, ManualStatusForm, TrackingForm } from "@/components/admin-forms";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/modules/orders/status";
import { formatPrice } from "@/lib/utils";

type FileRow = {
  id: string;
  storage_key: string;
  original_filename: string | null;
  role: string;
  size_bytes: number | null;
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
    .select("product_id, quantity, specs, unit_price_cents")
    .eq("order_id", id)
    .limit(1)
    .maybeSingle();

  const { data: files } = await supabase
    .from("order_files")
    .select("id, storage_key, original_filename, role, size_bytes")
    .eq("order_id", id);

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
              <dd>{item?.product_id ?? "—"}</dd>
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
        </section>

        <section className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold">Files</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {artworkLinks.length === 0 && (
              <li className="text-muted-foreground">No files linked yet.</li>
            )}
            {artworkLinks.map((f) => (
              <li key={f.name} className="flex items-center justify-between gap-4">
                <span className="truncate">{f.name}</span>
                {f.url ? (
                  <a
                    href={f.url}
                    className="shrink-0 font-mono text-xs text-accent-ink underline"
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

          <h2 className="mt-8 font-display text-xl font-bold">History</h2>
          <ol className="mt-3 space-y-2">
            {((events ?? []) as {
              created_at: string;
              status: string;
              note: string | null;
              actor: string | null;
            }[]).map((e) => (
              <li key={e.created_at} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="font-mono text-xs text-muted-foreground">
                  {new Date(e.created_at).toLocaleString()}
                </span>
                <StatusChip status={e.status} />
                {e.note && <span className="text-muted-foreground">{e.note}</span>}
                {e.actor && (
                  <span className="font-mono text-[11px] text-muted-foreground">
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

export default function AdminOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<main className="py-16" />}>
      <Detail params={params} />
    </Suspense>
  );
}
