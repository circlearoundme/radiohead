import { ContentPage } from "@/components/content-page";
import { getProducts } from "@/modules/catalog/repo";
import { getServerDict } from "@/i18n/server";


export const metadata = { title: "Sample pack — PrintHub" };

export default async function SamplesPage() {
  const { dict } = await getServerDict();
  const products = await getProducts();
  return (
    <ContentPage kicker={dict.content.samples.kicker} title={dict.content.samples.title}>
      <p>{dict.content.samples.intro}</p>
      <div className="not-prose mt-8 grid gap-4 sm:grid-cols-2">
        {products.slice(0, 6).map((p) => (
          <div key={p.slug} className="rounded-card border border-border bg-surface p-5">
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
              {p.slug}
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">{p.name}</p>
            <p className="mt-2 text-xs">{p.fileHint}</p>
          </div>
        ))}
      </div>
      <p className="mt-8">
        <a href="mailto:samples@printhub.example" className="text-accent-ink underline">
          samples@printhub.example
        </a>{" "}{dict.content.samples.outro}
      </p>
    </ContentPage>
  );
}
