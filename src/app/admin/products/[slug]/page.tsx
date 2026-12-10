import { notFound } from "next/navigation";
import { supabaseServiceClient } from "@/lib/supabase/service";
import {
  AddOptionForm,
  AddSupplierForm,
  AddTierForm,
  GroupLabelForm,
  OptionRow,
  ProductCoreForm,
  SupplierRow,
  TierRow,
} from "@/components/admin-forms";
import { HelpMark } from "@/components/help-mark";
import { CUSTOM_SIZE_MAX_MM, SIZE_TIERS_MM2 } from "@/modules/pricing/quote";
import { requireAdmin } from "@/modules/auth/require-admin";

const EXAMPLE_DIMS: { maxAreaMm2: number; example: string }[] = [
  { maxAreaMm2: 10_000, example: "up to 100 × 100 mm" },
  { maxAreaMm2: 62_500, example: "up to 250 × 250 mm" },
  { maxAreaMm2: 250_000, example: "up to 500 × 500 mm" },
  { maxAreaMm2: 1_000_000, example: "up to 1 × 1 m" },
  { maxAreaMm2: 6_000_000, example: "up to 3 × 2 m" },
];

export const metadata = { title: "Product (admin)" };

export default async function AdminProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requireAdmin();
  const { slug } = await params;
  const supabase = await supabaseServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Product</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          The database is not configured, so products cannot be managed here.
        </p>
      </main>
    );
  }

  const { data: product } = await supabase
    .from("products")
    .select(
      "id, slug, name, tagline, description, tagline_lt, description_lt, base_price_cents, default_quantity, max_quantity, file_hint, image_url, active",
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!product) notFound();

  const [{ data: options }, { data: rules }, { data: suppliers }] = await Promise.all([
    supabase
      .from("product_options")
      .select(
        "name, value, price_modifier_cents, group_label, option_label, group_label_lt, option_label_lt",
      )
      .eq("product_id", product.id)
      .order("name")
      .order("value"),
    supabase
      .from("pricing_rules")
      .select("min_quantity, max_quantity, unit_price_cents")
      .eq("product_id", product.id)
      .order("min_quantity"),
    supabase
      .from("product_suppliers")
      .select("suppliers(id, name, email, phone)")
      .eq("product_id", product.id)
      .order("name", { referencedTable: "suppliers" }),
  ]);
  const supplierRows = ((suppliers ?? []) as unknown as {
    suppliers: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
    } | null;
  }[])
    .map((r) => r.suppliers)
    .filter((sup): sup is NonNullable<typeof sup> => Boolean(sup));

  const sizes = (options ?? []).filter((o) => o.name === "size");
  const groups = (options ?? []).filter((o) => o.name !== "size");
  const groupNames = [...new Set(groups.map((o) => o.name))];

  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {product.name}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-1 font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
        {product.slug}
      </p>

      <section className="mt-10 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">Basics</h2>
        <div className="mt-4">
          <ProductCoreForm
            product={{
              slug: product.slug,
              name: product.name,
              tagline: product.tagline ?? "",
              description: product.description ?? "",
              taglineLt: product.tagline_lt ?? "",
              descriptionLt: product.description_lt ?? "",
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

      <section className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">
          Size surcharges{" "}
          <HelpMark text="Per-piece cents added on top of the tier unit price when the customer picks that preset size. Example: tier 0.10 €/pc + A4 surcharge 0.10 € = 0.20 €/pc. Only applies to preset sizes — custom sizes use the area multiplier below." />
        </h2>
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
              optionLabelLt={o.option_label_lt ?? ""}
              priceModifierCents={o.price_modifier_cents}
            />
          ))}
        </div>
        <AddOptionForm slug={product.slug} name="size" groupLabel="Size" />
        <GroupLabelForm
          slug={product.slug}
          name="size"
          groupLabel={sizes[0]?.group_label ?? "Size"}
          groupLabelLt={sizes[0]?.group_label_lt ?? ""}
        />
      </section>

      <section className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">
          Custom size pricing{" "}
          <HelpMark text="When a customer picks the Custom size and types width × height, the area (width × height, mm²) falls into one of these brackets. The tier unit price is multiplied by the bracket's multiplier. Preset sizes are not affected — they use the surcharges above." />
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Applies only to the <em>Custom</em> size in the configurator. The
          customer&apos;s width × height (in mm) gives an area in mm²; the bracket
          it falls into multiplies the tier unit price.
        </p>
        <div className="mt-4 w-full max-w-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-[0.06em] text-muted-foreground">
              <th className="py-1.5 font-normal">Area</th>
              <th className="py-1.5 font-normal">Example</th>
              <th className="py-1.5 font-normal">Unit price ×</th>
            </tr>
          </thead>
          <tbody>
            {SIZE_TIERS_MM2.map((t, i) => (
              <tr key={t.maxAreaMm2} className="border-b border-border last:border-b-0">
                <td className="py-1.5 font-label text-xs">
                  ≤ {(t.maxAreaMm2 / 1_000_000).toLocaleString()} m²
                </td>
                <td className="py-1.5 text-muted-foreground">
                  {EXAMPLE_DIMS[i]?.example ?? "—"}
                </td>
                <td className="py-1.5 font-label text-sm">{t.multiplier}×</td>
              </tr>
            ))}
            <tr className="border-t border-border">
              <td className="py-1.5 font-label text-xs">larger</td>
              <td className="py-1.5 text-muted-foreground">beyond 6 m²</td>
              <td className="py-1.5 font-label text-sm">5×</td>
            </tr>
          </tbody>
        </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Each side is limited to 1–{CUSTOM_SIZE_MAX_MM.toLocaleString()} mm in
          the configurator. Example: 250 × 250 mm = 62,500 mm² → 1.5× — so a
          0.10 €/pc tier becomes 0.15 €/pc. This ladder is shared by all
          products today.
        </p>
      </section>

      {groupNames.map((name) => {
        const groupOptions = groups.filter((o) => o.name === name);
        return (
          <section key={name} className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6">
            <h2 className="font-display text-xl font-bold">
              {groupOptions[0].group_label ?? name}
            </h2>
            <GroupLabelForm
              slug={product.slug}
              name={name}
              groupLabel={groupOptions[0].group_label ?? name}
              groupLabelLt={groupOptions[0].group_label_lt ?? ""}
            />
            <div className="mt-4">
              {groupOptions.map((o) => (
                <OptionRow
                  key={`${o.name}/${o.value}`}
                  slug={product.slug}
                  name={o.name}
                  value={o.value}
                  optionLabel={o.option_label ?? o.value}
                  optionLabelLt={o.option_label_lt ?? ""}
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

      <section className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">
          Suppliers{" "}
          <HelpMark text="A product can be produced by more than one supplier. The admin order view lists all suppliers registered here, so staff can pick who produces a given job." />
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Who can produce this good. Adding a name reuses an existing
          supplier.
        </p>
        <div className="mt-4">
          {supplierRows.length === 0 && (
            <p className="text-sm text-muted-foreground">No suppliers yet.</p>
          )}
          {supplierRows.map((supplier) => (
            <SupplierRow
              key={supplier.id}
              slug={product.slug}
              supplier={supplier}
            />
          ))}
        </div>
        <AddSupplierForm slug={product.slug} />
      </section>

      <section className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">New option group</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Groups are rows keyed by a lowercase key (e.g. <code>fixing</code>)
          with a display label. The configurator renders any group
          automatically — sizes, fixings, stocks, finishes all grow the same
          way. Keep 2–6 values per group so the radio chips stay readable.
        </p>
        <AddOptionForm slug={product.slug} name="" groupLabel="" />
      </section>

      <section className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">
          Tier prices{" "}
          <HelpMark text="Unit price per piece for quantities in the tier's range. The live configurator picks the tier whose range contains the entered quantity. Option and size surcharges are added on top; custom sizes multiply this price." />
        </h2>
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
