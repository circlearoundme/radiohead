import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { getProductBySlug } from "@/modules/catalog/repo";
import { products as staticProducts, fromPrice } from "@/modules/catalog/products";
import { OrderPage } from "@/components/order-page";
import { formatPrice } from "@/lib/utils";

export function generateStaticParams() {
  return staticProducts.map((p) => ({ slug: p.slug }));
}

export default async function ProductOrderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
      <main className="py-8">
        <Link
          href="/order"
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-accent"
        >
          ← All products
        </Link>
        <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">
          {product.name}
          <span className="text-accent">.</span>
        </h1>
        <p className="mt-2 max-w-xl text-muted-foreground">{product.description}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          from {formatPrice(fromPrice(product))} per piece
        </p>
        <OrderPage product={product} />
      </main>
    </div>
  );
}
