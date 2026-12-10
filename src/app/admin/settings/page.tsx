import { supabaseServiceClient } from "@/lib/supabase/service";
import { SettingsForm } from "@/components/admin-settings";
import { requireAdmin } from "@/modules/auth/require-admin";
import { getServerDict } from "@/i18n/server";

export default async function AdminSettingsPage() {
  await requireAdmin();
  const { dict } = await getServerDict();
  const supabase = await supabaseServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {dict.admin.nav.settings}<span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {dict.admin.settings.dbMissing}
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
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {dict.admin.nav.settings}<span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {dict.admin.settings.intro}
      </p>

      <section className="mt-8 rounded-card border border-border bg-surface p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">{dict.admin.settings.minOrder}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {dict.admin.settings.minOrderNote}
        </p>
        <div className="mt-4">
          <SettingsForm initialMinOrderCents={data?.min_order_cents ?? 0} />
        </div>
      </section>
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.settings };
}
