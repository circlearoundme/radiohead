import { SiteHeader } from "@/components/site-header";
import Link from "next/link";
import { getProducts } from "@/modules/catalog/repo";
import { fromPrice } from "@/modules/catalog/products";
import { formatPrice } from "@/lib/utils";


export default async function OrderIndexPage() {
  const products = await getProducts();

  return (
    <div className="mx-auto max-w-5xl px-6">
      <SiteHeader />
      <main className="py-8">
        <h1 className="font-display text-5xl">Configure a print job</h1>
        <p className="mt-2 text-muted-foreground">
          Pick a product. The price updates as you choose size, quantity and
          turnaround.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {products.map((p) => (
            <Link
              key={p.slug}
              href={`/products/${p.slug}/order`}
              className="group rounded-card border border-border bg-surface p-8 transition-all duration-300 hover:border-accent hover:shadow-lg hover:shadow-accent/10"
            >
              <h2 className="font-display text-3xl group-hover:text-accent">
                {p.name}
              </h2>
              <p className="mt-2 text-muted-foreground">{p.tagline}</p>
              <p className="mt-4 text-sm text-muted-foreground">
                from{" "}
                <span className="font-medium text-foreground">
                  {formatPrice(fromPrice(p))}
                </span>{" "}
                per piece
              </p>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
