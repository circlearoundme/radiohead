import type { Turnaround } from "@/modules/pricing/engine";
import { products as staticProducts, type Product } from "./products";

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  base_price_cents: number;
  default_quantity: number;
  max_quantity: number;
  file_hint: string | null;
  image_url: string | null;
  turnaround: string[];
};

type OptionRow = {
  product_id: string;
  name: string;
  value: string;
  price_modifier_cents: number;
  group_label: string | null;
  option_label: string | null;
  metadata: { widthMm?: number; heightMm?: number } | null;
};

type RuleRow = {
  product_id: string;
  min_quantity: number;
  max_quantity: number;
  unit_price_cents: number;
};

export type CatalogRows = {
  products: ProductRow[];
  options: OptionRow[];
  rules: RuleRow[];
};

export function mapCatalog(rows: CatalogRows): Product[] {
  const optionsByProduct = new Map<string, OptionRow[]>();
  for (const o of rows.options) {
    const list = optionsByProduct.get(o.product_id) ?? [];
    list.push(o);
    optionsByProduct.set(o.product_id, list);
  }

  const rulesByProduct = new Map<string, RuleRow[]>();
  for (const r of rows.rules) {
    const list = rulesByProduct.get(r.product_id) ?? [];
    list.push(r);
    rulesByProduct.set(r.product_id, list);
  }

  return rows.products.map((p) => {
    // C2: the database id (uuid) travels with the product so order code can
    // reference products by id; static products fall back to the slug.
    const options = optionsByProduct.get(p.id) ?? [];
    const sizes = options
      .filter((o) => o.name === "size")
      .map((o) => ({
        value: o.value,
        label: o.option_label ?? o.value,
        widthMm: o.metadata?.widthMm ?? 0,
        heightMm: o.metadata?.heightMm ?? 0,
        priceModifierCents: o.price_modifier_cents,
      }));

    const groupNames = [...new Set(options.filter((o) => o.name !== "size").map((o) => o.name))];
    const optionGroups = groupNames.map((name) => {
      const groupOptions = options.filter((o) => o.name === name);
      return {
        name,
        label: groupOptions[0].group_label ?? name,
        options: groupOptions.map((o) => ({
          value: o.value,
          label: o.option_label ?? o.value,
          priceModifierCents: o.price_modifier_cents,
        })),
      };
    });

    const tiers = (rulesByProduct.get(p.id) ?? [])
      .map((r) => ({
        min: r.min_quantity,
        max: r.max_quantity,
        unitPriceCents: r.unit_price_cents,
      }))
      .sort((a, b) => a.min - b.min);

    const turnaround = (p.turnaround?.length ? p.turnaround : ["standard"]) as Turnaround[];

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      tagline: p.tagline ?? "",
      description: p.description ?? "",
      basePriceCents: p.base_price_cents,
      tiers,
      defaultQuantity: p.default_quantity,
      maxQuantity: p.max_quantity,
      sizes,
      optionGroups,
      turnaround,
      fileHint: p.file_hint ?? "",
      imageUrl: p.image_url ?? null,
    };
  });
}

export async function getProducts(): Promise<Product[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return staticProducts;

  try {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, anonKey);

    const [{ data: productRows, error: productError }, { data: optionRows, error: optionError }, { data: ruleRows, error: ruleError }] =
      await Promise.all([
        supabase.from("products").select("*").eq("active", true).order("created_at"),
        supabase.from("product_options").select("*"),
        supabase.from("pricing_rules").select("*"),
      ]);

    if (productError || optionError || ruleError) return staticProducts;
    if (!productRows?.length) return staticProducts;

    const mapped = mapCatalog({
      products: productRows as ProductRow[],
      options: (optionRows ?? []) as OptionRow[],
      rules: (ruleRows ?? []) as RuleRow[],
    });
    return mapped.filter((p) => p.sizes.length > 0 && p.tiers.length > 0);
  } catch {
    return staticProducts;
  }
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  const all = await getProducts();
  return all.find((p) => p.slug === slug);
}
