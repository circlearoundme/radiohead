import { adminServiceClient } from "@/modules/admin/service";
import { SettingsForm } from "@/components/admin-settings";
import { requireAdmin } from "@/modules/auth/require-admin";

export const metadata = { title: "Settings (admin)" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">
          Settings<span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          The database is not configured, so settings cannot be managed here.
        </p>
      </main>
    );
  }

  const { data } = await supabase
    .from("app_settings")
    .select("min_order_cents")
    .eq("id", 1)
    .maybeSingle<{ min_order_cents: number }>();

  return (
    <main className="py-16">
      <h1 className="font-display text-4xl font-bold tracking-tight">
        Settings<span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Shop-wide rules. Changes apply to every product page immediately.
      </p>

      <section className="mt-8 rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold">Minimum order value</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Orders whose total is below this value are priced up to it — the
          configurator shows the floored total live, and the server enforces
          the same value when the order is placed. Set 0 to disable.
        </p>
        <div className="mt-4">
          <SettingsForm initialMinOrderCents={data?.min_order_cents ?? 0} />
        </div>
      </section>
    </main>
  );
}
