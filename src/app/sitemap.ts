import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";
import { getProducts } from "@/modules/catalog/repo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/order`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/templates`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/samples`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/legal/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/legal/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/legal/imprint`, changeFrequency: "yearly", priority: 0.2 },
  ];

  // One configurable order page per product.
  let products: Awaited<ReturnType<typeof getProducts>> = [];
  try {
    products = await getProducts();
  } catch {
    products = [];
  }
  const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${base}/products/${p.slug}/order`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticEntries, ...productEntries];
}
