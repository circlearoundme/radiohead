import { OrderTimeline } from "@/components/order-timeline";

export default function DemoOrderStatusPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm tracking-widest text-muted-foreground uppercase">
        Order PH-2024-0001
      </p>
      <h1 className="mt-2 text-3xl font-medium">A5 flyers, 250 pcs</h1>
      <p className="mt-1 text-muted-foreground">Matte finish · 135g silk · standard turnaround</p>
      <div className="mt-12 rounded-card border border-border bg-surface p-6">
        <OrderTimeline status="prepress_check" />
      </div>
    </main>
  );
}
