import type { Turnaround } from "@/modules/pricing/engine";
import type { Locale } from "@/i18n";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { supabaseAnonClient } from "@/lib/supabase/anon";
import { products as staticProducts, type Product } from "./products";

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  // 0026: Lithuanian copy lives next to the English one. Null/empty falls back.
  tagline_lt: string | null;
  description_lt: string | null;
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
  group_label_lt: string | null;
  option_label_lt: string | null;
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

// The storefront asks for one locale and gets one string: the row keeps both
// columns in the database, but a page never receives copy it does not render.
// English is the fallback rather than the other translation, because the English
// column is the one that can never be empty — it is what the admin form requires.
function pick(locale: Locale, en: string | null, lt: string | null, fallback: string): string {
  const chosen = locale === "lt" && lt?.trim() ? lt : en;
  return chosen?.trim() ? chosen : fallback;
}

export function mapCatalog(rows: CatalogRows, locale: Locale = "en"): Product[] {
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
        label: pick(locale, o.option_label, o.option_label_lt, o.value),
        widthMm: o.metadata?.widthMm ?? 0,
        heightMm: o.metadata?.heightMm ?? 0,
        priceModifierCents: o.price_modifier_cents,
      }));

    const groupNames = [...new Set(options.filter((o) => o.name !== "size").map((o) => o.name))];
    const optionGroups = groupNames.map((name) => {
      const groupOptions = options.filter((o) => o.name === name);
      return {
        name,
        label: pick(
          locale,
          groupOptions[0].group_label,
          groupOptions[0].group_label_lt,
          name,
        ),
        options: groupOptions.map((o) => ({
          value: o.value,
          label: pick(locale, o.option_label, o.option_label_lt, o.value),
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
      tagline: pick(locale, p.tagline, p.tagline_lt, ""),
      description: pick(locale, p.description, p.description_lt, ""),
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

export async function getProducts(locale: Locale = "en"): Promise<Product[]> {
  if (!isSupabaseConfigured()) return staticProducts;

  try {
    const supabase = await supabaseAnonClient();
    if (!supabase) return staticProducts;

    const [{ data: productRows, error: productError }, { data: optionRows, error: optionError }, { data: ruleRows, error: ruleError }] =
      await Promise.all([
        supabase.from("products").select("*").eq("active", true).order("created_at"),
        supabase.from("product_options").select("*"),
        supabase.from("pricing_rules").select("*"),
      ]);

    if (productError || optionError || ruleError) return staticProducts;
    if (!productRows?.length) return staticProducts;

    const mapped = mapCatalog(
      {
        products: productRows as ProductRow[],
        options: (optionRows ?? []) as OptionRow[],
        rules: (ruleRows ?? []) as RuleRow[],
      },
      locale,
    );
    return mapped.filter((p) => p.sizes.length > 0 && p.tiers.length > 0);
  } catch {
    return staticProducts;
  }
}

// One product, three filtered reads, instead of the whole catalog. `/api/price`
// is an unauthenticated endpoint hit on every keystroke pause in the
// configurator, and it used to load every product, option and pricing rule in
// the shop to price one of them.
export async function getProductBySlug(
  slug: string,
  locale: Locale = "en",
): Promise<Product | undefined> {
  if (!isSupabaseConfigured()) {
    return staticProducts.find((p) => p.slug === slug);
  }

  try {
    const supabase = await supabaseAnonClient();
    if (!supabase) return staticProducts.find((p) => p.slug === slug);

    const { data: productRow, error } = await supabase
      .from("products")
      .select("*")
      .eq("slug", slug)
      .eq("active", true)
      .maybeSingle<ProductRow>();

    // Two different questions with two different answers. "The catalog has no
    // such product" is the bundled-catalog case, where `getProducts` knows what
    // to serve. "The read failed" is not: falling back there would quote the
    // hardcoded price of a bundled product for a database product, and that
    // number is what the customer is charged. So a failure fails closed.
    if (error) {
      console.error("getProductBySlug: products read failed", error);
      return undefined;
    }
    if (!productRow) return (await getProducts(locale)).find((p) => p.slug === slug);

    const [
      { data: optionRows, error: optionError },
      { data: ruleRows, error: ruleError },
    ] = await Promise.all([
      supabase.from("product_options").select("*").eq("product_id", productRow.id),
      supabase.from("pricing_rules").select("*").eq("product_id", productRow.id),
    ]);
    // Fail closed: a product with no tiers maps to nothing below, which is a 404
    // at `/api/price` and a refused order. Falling back to the bundled catalog
    // here would quote a *static* price for a database product, and that number
    // is what the customer is charged.
    if (optionError || ruleError) {
      console.error("getProductBySlug: catalog read failed", optionError ?? ruleError);
      return undefined;
    }

    const mapped = mapCatalog(
      {
        products: [productRow],
        options: (optionRows ?? []) as OptionRow[],
        rules: (ruleRows ?? []) as RuleRow[],
      },
      locale,
    );
    return mapped.find((p) => p.sizes.length > 0 && p.tiers.length > 0);
  } catch (e) {
    // Same rule as the read error above: an unreachable database is not a licence
    // to charge a price from the source file.
    console.error("getProductBySlug: catalog unreachable", e);
    return undefined;
  }
}
