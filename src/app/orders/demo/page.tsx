import { OrderTimeline } from "@/components/order-timeline";
import { getServerDict } from "@/i18n/server";


export default async function DemoOrderStatusPage() {
  const { dict } = await getServerDict();
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm tracking-widest text-muted-foreground uppercase">
        {dict.orders.demoId}
      </p>
      <h1 className="mt-2 text-3xl font-medium">{dict.orders.demoTitle}</h1>
      <p className="mt-1 text-muted-foreground">{dict.orders.demoSub}</p>
      <div className="mt-12 rounded-card border border-border bg-surface p-6">
        <OrderTimeline status="prepress_check" />
      </div>
    </main>
  );
}
