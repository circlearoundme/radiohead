import { redirect } from "next/navigation";
import { products } from "@/modules/catalog/products";


export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export default async function LegacyOrderSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (products.some((p) => p.slug === slug)) {
    redirect(`/products/${slug}/order`);
  }
  redirect("/order");
}
