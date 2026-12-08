import { isSupabaseConfigured } from "@/lib/supabase/config";

export type AssetKind = "sample" | "template";

export type Asset = {
  id: string;
  kind: AssetKind;
  title: string;
  description: string | null;
  category: string | null;
  fileKey: string | null;
  fileName: string | null;
  fileSize: number | null;
  sortOrder: number;
  active: boolean;
  updatedAt: string;
};

type AssetRow = {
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

function mapAsset(r: AssetRow): Asset {
  return {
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
  };
}

// Anon-key client: RLS allows anyone to read active assets.
async function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, anon);
}

export async function listAssets(kind: AssetKind): Promise<Asset[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await publicClient();
    const { data, error } = await supabase!
      .from("assets")
      .select(
        "id, kind, title, description, category, file_key, file_name, file_size, sort_order, active, updated_at",
      )
      .eq("kind", kind)
      .eq("active", true)
      .order("sort_order")
      .order("created_at");
    if (error) return [];
    return (data ?? []).map((r) => mapAsset(r as AssetRow));
  } catch {
    return [];
  }
}

export function assetPublicUrl(fileKey: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return `${url}/storage/v1/object/public/assets/${fileKey}`;
}

export function placeholderUrl(kind: AssetKind): string {
  return `/placeholders/${kind}.pdf`;
}

export function assetDownloadUrl(asset: Asset): string {
  return asset.fileKey ? assetPublicUrl(asset.fileKey) : placeholderUrl(asset.kind);
}

export function formatAssetBytes(n: number | null): string {
  if (n === null) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
