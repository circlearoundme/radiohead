import Link from "next/link";
import { adminServiceClient } from "@/modules/admin/service";
import { formatPrice } from "@/i18n/format";
import { requireAdmin } from "@/modules/auth/require-admin";

export const metadata = { title: "Products (admin)" };

export default async function AdminProductsPage() {
  await requireAdmin();
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">Products</h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          The database is not configured, so there are no products to manage.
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
      <h1 className="font-display text-4xl font-bold tracking-tight">Products</h1>
      <Link
        href="/admin/products/new"
        className="mt-6 inline-flex min-h-11 items-center border border-foreground bg-foreground px-5 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e]"
      >
        New product
      </Link>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Prices are stored in cents per unit. Edits appear on the storefront immediately.
      </p>
      <div className="mt-8 overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border font-label text-xs uppercase tracking-[0.07em] text-muted-foreground">
              <th className="p-4 text-left">Product</th>
              <th className="p-4 text-left">Base price</th>
              <th className="p-4 text-left">Qty range</th>
              <th className="p-4 text-left">Active</th>
            </tr>
          </thead>
          <tbody>
            {(products ?? []).map((p) => (
              <tr key={p.slug} className="border-b border-border last:border-b-0">
                <td className="p-4">
                  <Link href={`/admin/products/${p.slug}`} className="font-medium text-accent-ink">
                    {p.name}
                  </Link>
                  <span className="ml-2 font-label text-xs text-muted-foreground">{p.slug}</span>
                </td>
                <td className="p-4">{formatPrice(p.base_price_cents)}</td>
                <td className="p-4 font-label text-xs">
                  {p.default_quantity}–{p.max_quantity}
                </td>
                <td className="p-4">{p.active ? "Yes" : "Hidden"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
