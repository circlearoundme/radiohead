import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { getProductBySlug } from "@/modules/catalog/repo";
import { products as staticProducts, fromPrice } from "@/modules/catalog/products";
import { OrderPage } from "@/components/order-page";
import { jsonLd } from "@/lib/json-ld";
import { formatPrice, interpolate } from "@/i18n/format";
import { productName } from "@/i18n/catalog";
import { getServerDict } from "@/i18n/server";
import { getSettings } from "@/modules/settings/repo";
import { cspNonce } from "@/lib/nonce";



export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { locale, dict } = await getServerDict();
  const product = await getProductBySlug(slug, locale);
  const name = productName(dict, slug, product?.name ?? slug);
  return {
    title: name
      ? interpolate(dict.meta.productOrderTitle, { product: name })
      : dict.meta.orderTitle,
    alternates: {
      canonical: `/products/${slug}/order`,
      languages: {
        en: `/products/${slug}/order`,
        lt: `/lt/products/${slug}/order`,
      },
    },
    description: name
      ? interpolate(dict.meta.productOrderDescription, { product: name })
      : dict.meta.orderDescription,
  };
}

export function generateStaticParams() {
  return staticProducts.map((p) => ({ slug: p.slug }));
}

export default async function ProductOrderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const nonce = await cspNonce();
  const { locale, dict } = await getServerDict();
  const product = await getProductBySlug(slug, locale);
  if (!product) notFound();

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "EUR",
      lowPrice: (Math.min(...product.tiers.map((t) => t.unitPriceCents)) / 100).toFixed(2),
      highPrice: (Math.max(...product.tiers.map((t) => t.unitPriceCents)) / 100).toFixed(2),
      offerCount: product.tiers.length,
      // All catalog products are orderable; availability stays in stock.
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <main className="py-8">
        <Link
          href="/order"
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-accent-ink"
        >
          ← {dict.header.products}
        </Link>
        <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
          {productName(dict, product.slug, product.name)}
          <span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-2 max-w-xl text-muted-foreground">{product.description}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {dict.catalog.from} {formatPrice(fromPrice(product), locale)} {dict.landing.perPiece}
        </p>
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: jsonLd(productSchema) }}
        />

        <OrderPage product={product} minOrderCents={(await getSettings()).minOrderCents} />
      </main>
    </div>
  );
}
