import { NewProductForm } from "@/components/admin-forms";

export const metadata = { title: "New product — PrintHub admin" };

export default function AdminNewProductPage() {
  return (
    <main className="py-16">
      <h1 className="font-display text-4xl font-bold tracking-tight">
        New product<span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Created with one size option and a single pricing tier so it is orderable immediately.
        Add further options, sizes and tiers from the product&apos;s edit page.
      </p>
      <section className="mt-8 max-w-xl rounded-card border border-border bg-surface p-6">
        <NewProductForm />
      </section>
    </main>
  );
}
