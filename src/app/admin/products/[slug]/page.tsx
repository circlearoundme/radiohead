import { notFound } from "next/navigation";
import { adminServiceClient } from "@/modules/admin/service";
import {
  AddOptionForm,
  AddTierForm,
  OptionRow,
  ProductCoreForm,
  TierRow,
} from "@/components/admin-forms";

export const metadata = { title: "Product — PrintHub admin" };

export default async function AdminProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">Product</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          The database is not configured, so products cannot be managed here.
        </p>
      </main>
    );
  }

  const { data: product } = await supabase
    .from("products")
    .select(
      "id, slug, name, tagline, description, base_price_cents, default_quantity, max_quantity, file_hint, image_url, active",
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!product) notFound();

  const [{ data: options }, { data: rules }] = await Promise.all([
    supabase
      .from("product_options")
      .select("name, value, price_modifier_cents, group_label, option_label")
      .eq("product_id", product.id)
      .order("name")
      .order("value"),
    supabase
      .from("pricing_rules")
      .select("min_quantity, max_quantity, unit_price_cents")
      .eq("product_id", product.id)
      .order("min_quantity"),
  ]);

  const sizes = (options ?? []).filter((o) => o.name === "size");
  const groups = (options ?? []).filter((o) => o.name !== "size");
  const groupNames = [...new Set(groups.map((o) => o.name))];

  return (
    <main className="py-16">
      <h1 className="font-display text-4xl font-bold tracking-tight">
        {product.name}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-1 font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">
        {product.slug}
      </p>

      <section className="mt-10 rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold">Basics</h2>
        <div className="mt-4">
          <ProductCoreForm
            product={{
              slug: product.slug,
              name: product.name,
              tagline: product.tagline ?? "",
              description: product.description ?? "",
              basePriceCents: product.base_price_cents,
              defaultQuantity: product.default_quantity,
              maxQuantity: product.max_quantity,
              fileHint: product.file_hint ?? "",
              imageUrl: product.image_url ?? "",
              active: product.active,
            }}
          />
        </div>
      </section>

      <section className="mt-6 rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold">Size surcharges</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Added to the tier unit price, per piece, in cents.
        </p>
        <div className="mt-4">
          {sizes.map((o) => (
            <OptionRow
              key={`${o.name}/${o.value}`}
              slug={product.slug}
              name={o.name}
              value={o.value}
              optionLabel={o.option_label ?? o.value}
              priceModifierCents={o.price_modifier_cents}
            />
          ))}
        </div>
        <AddOptionForm slug={product.slug} name="size" groupLabel="Size" />
      </section>

      {groupNames.map((name) => {
        const groupOptions = groups.filter((o) => o.name === name);
        return (
          <section key={name} className="mt-6 rounded-card border border-border bg-surface p-6">
            <h2 className="font-display text-xl font-bold">
              {groupOptions[0].group_label ?? name}
            </h2>
            <div className="mt-4">
              {groupOptions.map((o) => (
                <OptionRow
                  key={`${o.name}/${o.value}`}
                  slug={product.slug}
                  name={o.name}
                  value={o.value}
                  optionLabel={o.option_label ?? o.value}
                  priceModifierCents={o.price_modifier_cents}
                />
              ))}
            </div>
            <AddOptionForm
              slug={product.slug}
              name={name}
              groupLabel={groupOptions[0].group_label ?? name}
            />
          </section>
        );
      })}

      <section className="mt-6 rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold">New option group</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Groups are rows keyed by a lowercase key (e.g. <code>fixing</code>)
          with a display label. The configurator renders any group
          automatically — sizes, fixings, stocks, finishes all grow the same
          way. Keep 2–6 values per group so the radio chips stay readable.
        </p>
        <AddOptionForm slug={product.slug} name="" groupLabel="" />
      </section>

      <section className="mt-6 rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold">Tier prices</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Unit price in cents for each quantity tier.
        </p>
        <div className="mt-4">
          {(rules ?? []).map((r) => (
            <TierRow
              key={r.min_quantity}
              slug={product.slug}
              minQuantity={r.min_quantity}
              maxQuantity={r.max_quantity}
              unitPriceCents={r.unit_price_cents}
            />
          ))}
        </div>
        <AddTierForm slug={product.slug} />
      </section>
    </main>
  );
}
