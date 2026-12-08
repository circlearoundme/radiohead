import { OrderTimeline } from "@/components/order-timeline";
import { SiteHeader } from "@/components/site-header";
import { getServerDict } from "@/i18n/server";

export const metadata = {
  // Private pages carry no SEO value and must stay out of indexes.
  robots: { index: false, follow: false },
};


export default async function DemoOrderStatusPage() {
  const { locale, dict } = await getServerDict();
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <main className="max-w-3xl py-16">
        <p className="text-sm tracking-widest text-muted-foreground uppercase">
          {dict.orders.demoId}
        </p>
        <h1 className="mt-2 text-3xl font-medium">{dict.orders.demoTitle}</h1>
        <p className="mt-1 text-muted-foreground">{dict.orders.demoSub}</p>
        <div className="mt-12 rounded-card border border-border bg-surface p-6">
          <OrderTimeline status="prepress_check" />
        </div>
        <p className="mt-8 border-l-2 border-accent bg-accent-soft p-4 text-sm">
          {dict.orders.demoNote}
        </p>
      </main>
    </div>
  );
}
