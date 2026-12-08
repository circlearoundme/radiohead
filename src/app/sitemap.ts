import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";
import { getProducts } from "@/modules/catalog/repo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();

  const entry = (
    path: string,
    changeFrequency: "weekly" | "monthly" | "yearly",
    priority: number,
  ): MetadataRoute.Sitemap[number] => ({
    url: `${base}${path}`,
    changeFrequency,
    priority,
    alternates: {
      // English is the bare path; Lithuanian is the /lt prefix (rendered by
      // the middleware rewrite) -- declared for hreflang.
      languages: { en: `${base}${path}`, lt: `${base}/lt${path}` },
    },
  });

  const staticEntries: MetadataRoute.Sitemap = [
    entry("/", "weekly", 1),
    entry("/order", "weekly", 0.9),
    entry("/templates", "monthly", 0.6),
    entry("/samples", "monthly", 0.6),
    entry("/legal/terms", "yearly", 0.2),
    entry("/legal/privacy", "yearly", 0.2),
    entry("/legal/imprint", "yearly", 0.2),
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
    changeFrequency: "weekly" as const,
    priority: 0.8,
    alternates: {
      languages: {
        en: `${base}/products/${p.slug}/order`,
        lt: `${base}/lt/products/${p.slug}/order`,
      },
    },
  }));

  return [...staticEntries, ...productEntries];
}
