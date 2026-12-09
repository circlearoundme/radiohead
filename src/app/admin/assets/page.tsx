import { adminServiceClient } from "@/modules/admin/service";
import { AddAssetForm, AssetsSearchList } from "@/components/admin-assets";
import type { Asset, AssetKind } from "@/modules/assets/repo";
import { requireAdmin } from "@/modules/auth/require-admin";

export const metadata = { title: "Samples & templates (admin)" };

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
  const supabase = await adminServiceClient();

  if (!supabase) {
    return (
      <main className="py-16">
        <h1 className="font-display text-4xl font-bold tracking-tight">
          Samples &amp; templates<span className="text-accent-ink">.</span>
        </h1>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          The database is not configured, so assets cannot be managed here.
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
      <h1 className="font-display text-4xl font-bold tracking-tight">
        Samples &amp; templates<span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-3 max-w-[60ch] text-muted-foreground">
        Everything added here appears on the public Samples and Templates
        pages with a download popup. Without an uploaded PDF, the download
        uses a placeholder file.
      </p>

      {all.length === 0 && (
        <p className="mt-6 border-l-2 border-accent bg-accent-soft/60 p-3 text-sm text-muted-foreground">
          Nothing added yet — the public pages currently show built-in
          placeholder cards with a placeholder PDF. Add your first entry
          below and it takes over the page immediately.
        </p>
      )}

      {all.length > 0 && (
        <section className="mt-8 rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold">
            All entries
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
          className="mt-6 rounded-card border border-border bg-surface p-6"
        >
          <h2 className="font-display text-xl font-bold">
            Add {kind === "sample" ? "a sample" : "a template"}
            <span className="ml-2 font-label text-sm text-muted-foreground">
              {kind === "sample" ? samples.length : templates.length} existing
            </span>
          </h2>
          <AddAssetForm kind={kind} />
        </section>
      ))}
    </main>
  );
}
