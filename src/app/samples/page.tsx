import { ContentPage } from "@/components/content-page";
import { getProducts } from "@/modules/catalog/repo";

export const metadata = { title: "Sample pack — PrintHub" };

export default async function SamplesPage() {
  const products = await getProducts();
  return (
    <ContentPage kicker="Samples" title="Feel the paper before you commit">
      <p>
        Every screen lies a little. Our free sample pack contains all paper
        stocks and finishes we print on, so you can judge gloss, grain and
        weight with your own hands before spending a cent.
      </p>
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
        Write to{" "}
        <a href="mailto:samples@printhub.example" className="text-accent underline">
          samples@printhub.example
        </a>{" "}
        with your postal address and we ship a pack within two working days.
        Free for businesses and consumers alike.
      </p>
    </ContentPage>
  );
}
