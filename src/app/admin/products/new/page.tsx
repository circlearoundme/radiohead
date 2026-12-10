import { NewProductForm } from "@/components/admin-forms";
import { requireAdmin } from "@/modules/auth/require-admin";
import { getServerDict } from "@/i18n/server";

export default async function AdminNewProductPage() {
  await requireAdmin();
  const { dict } = await getServerDict();

  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {dict.admin.products.newProduct}<span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {dict.admin.newProduct.note}
      </p>

      <section className="mt-8 max-w-xl rounded-card border border-border bg-surface p-4 sm:p-6">
        <NewProductForm />
      </section>
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.products.newProduct };
}
