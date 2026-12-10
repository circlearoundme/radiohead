import Link from "next/link";
import { supabaseServiceClient } from "@/lib/supabase/service";
import { formatPrice } from "@/i18n/format";
import { requireAdmin } from "@/modules/auth/require-admin";
import { getServerDict } from "@/i18n/server";

export default async function AdminProductsPage() {
  await requireAdmin();
  const { locale, dict } = await getServerDict();
  const supabase = await supabaseServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{dict.admin.nav.products}</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {dict.admin.products.dbMissing}
        </p>
      </main>
    );
  }

  const { data: products } = await supabase
    .from("products")
    .select("slug, name, base_price_cents, active, default_quantity, max_quantity")
    .order("name");

  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{dict.admin.nav.products}</h1>

      <Link
        href="/admin/products/new"
        className="mt-6 inline-flex min-h-11 items-center border border-foreground bg-foreground px-5 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on"
      >
        {dict.admin.products.newProduct}
      </Link>

      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {dict.admin.products.note}
      </p>

      <div className="mt-8 overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
              <th className="p-3 text-left sm:p-4">{dict.admin.products.product}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.products.basePrice}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.products.qtyRange}</th>
              <th className="p-3 text-left sm:p-4">{dict.admin.products.active}</th>
            </tr>
          </thead>
          <tbody>
            {(products ?? []).map((p) => (
              <tr key={p.slug} className="border-b border-border last:border-b-0">
                <td className="p-3 sm:p-4">
                  <Link href={`/admin/products/${p.slug}`} className="font-medium text-accent-ink">
                    {p.name}
                  </Link>
                  <span className="ml-2 font-label text-xs text-muted-foreground">{p.slug}</span>
                </td>
                <td className="p-3 sm:p-4">{formatPrice(p.base_price_cents, locale)}</td>
                <td className="p-3 font-label text-xs sm:p-4">
                  {p.default_quantity}–{p.max_quantity}
                </td>
                <td className="p-3 sm:p-4">
                  {p.active ? dict.admin.products.yes : dict.admin.products.hidden}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.products };
}
