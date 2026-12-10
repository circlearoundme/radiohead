import { SiteHeader } from "@/components/site-header";
import { Reveal } from "@/components/reveal";
import Link from "next/link";
import Image from "next/image";
import { getProducts } from "@/modules/catalog/repo";
import { fromPrice } from "@/modules/catalog/products";
import { ProductArt } from "@/components/product-art";
import { formatPrice } from "@/i18n/format";
import { getServerDict } from "@/i18n/server";
import { productName } from "@/i18n/catalog";
import { ArrowRight } from "lucide-react";

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return {
    title: dict.meta.orderTitle,
    description: dict.meta.orderDescription,
    alternates: {
      canonical: "/order",
      languages: { en: "/order", lt: "/lt/order" },
    },
  };
}

export default async function OrderIndexPage() {
  const { locale, dict } = await getServerDict();
  const products = await getProducts(locale);

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <main className="py-8">
        <h1 className="font-display text-5xl font-bold tracking-tight">
          {dict.catalog.title.replace(".", "")}<span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-2 text-muted-foreground">
          {dict.catalog.sub}
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {products.map((p, i) => {
            return (
              <Reveal key={p.slug} delay={0.05 * i}>
                <Link
                  href={`/products/${p.slug}/order`}
                  className="group flex flex-col overflow-hidden rounded-card border border-border bg-surface p-8 transition-[border-color] duration-200 hover:border-foreground focus-visible:border-foreground"
                >
                  <span className="relative flex h-28 items-center justify-center border-b border-border bg-accent-soft">
                    {p.imageUrl ? (
                      <Image
                        src={p.imageUrl}
                        alt={p.name}
                        fill
                        sizes="(min-width: 1024px) 340px, 100vw"
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <ProductArt slug={p.slug} className="h-24 w-24" />
                    )}
                  </span>
                  <span
                    className="mt-5 font-label text-xs uppercase tracking-[0.06em] text-accent-ink"
                  >
                    /{String(i + 1).padStart(2, "0")}
                  </span>
                  <h2 className="mt-1 font-display text-3xl font-bold tracking-tight">
                    {productName(dict, p.slug, p.name)}
                  </h2>
                  <p className="mt-2 text-muted-foreground">{p.tagline}</p>
                  <p className="mt-auto pt-6 text-sm text-muted-foreground">
                    {dict.catalog.from}{" "}
                    <span className="font-semibold text-foreground">
                      {formatPrice(fromPrice(p), locale)}
                    </span>{" "}
                    {dict.landing.perPiece}
                  </p>
                  {/* The catalog card had no call to action at all: it was a
                      link with nothing that said so. */}
                  <span className="mt-4 flex items-center gap-2 text-sm font-semibold text-accent-ink transition-transform duration-200 group-hover:translate-x-1">
                    {dict.landing.configure}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </main>
    </div>
  );
}
