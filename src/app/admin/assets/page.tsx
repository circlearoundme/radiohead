import { supabaseServiceClient } from "@/lib/supabase/service";
import { AddAssetForm, AssetsSearchList } from "@/components/admin-assets";
import type { Asset, AssetKind } from "@/modules/assets/repo";
import { requireAdmin } from "@/modules/auth/require-admin";
import { getServerDict } from "@/i18n/server";
import { interpolate } from "@/i18n/format";

type Row = {
  id: string;
  kind: AssetKind;
  title: string;
  description: string | null;
  category: string | null;
  file_key: string | null;
  file_name: string | null;
  file_size: number | null;
  sort_order: number;
  active: boolean;
  updated_at: string;
};

export default async function AdminAssetsPage() {
  await requireAdmin();
  const { dict } = await getServerDict();
  const supabase = await supabaseServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          {dict.admin.nav.assets}<span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          {dict.admin.assets.dbMissing}
        </p>
      </main>
    );
  }

  const { data } = await supabase
    .from("assets")
    .select(
      "id, kind, title, description, category, file_key, file_name, file_size, sort_order, active, updated_at",
    )
    .order("kind")
    .order("sort_order")
    .order("created_at");

  const rows = (data ?? []) as Row[];

  const toAsset = (r: Row): Asset => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    description: r.description,
    category: r.category,
    fileKey: r.file_key,
    fileName: r.file_name,
    fileSize: r.file_size,
    sortOrder: r.sort_order,
    active: r.active,
    updatedAt: r.updated_at,
  });

  const all = rows.map(toAsset);
  const samples = all.filter((a) => a.kind === "sample");
  const templates = all.filter((a) => a.kind === "template");

  return (
    <main className="py-16">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {dict.admin.nav.assets}<span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        {dict.admin.assets.intro}
      </p>

      {all.length === 0 && (
        <p className="mt-6 border-l-2 border-accent bg-accent-soft/60 p-3 text-sm text-muted-foreground">
          {dict.admin.assets.notice}
        </p>
      )}

      {all.length > 0 && (
        <section className="mt-8 rounded-card border border-border bg-surface p-4 sm:p-6">
          <h2 className="font-display text-xl font-bold">
            {dict.admin.assets.allEntries}
            <span className="ml-2 font-label text-sm text-muted-foreground">
              {all.length}
            </span>
          </h2>
          <div className="mt-4">
            <AssetsSearchList assets={all} />
          </div>
        </section>
      )}

      {(["sample", "template"] as const).map((kind) => (
        <section
          key={kind}
          className="mt-6 rounded-card border border-border bg-surface p-4 sm:p-6"
        >
          <h2 className="font-display text-xl font-bold">
            {kind === "sample"
              ? dict.admin.assets.addSample
              : dict.admin.assets.addTemplate}
            <span className="ml-2 font-label text-sm text-muted-foreground">
              {interpolate(dict.admin.assets.existing, {
                count: kind === "sample" ? samples.length : templates.length,
              })}
            </span>
          </h2>
          <AddAssetForm kind={kind} />
        </section>
      ))}
    </main>
  );
}

export async function generateMetadata() {
  const { dict } = await getServerDict();
  return { title: dict.admin.nav.assets };
}
