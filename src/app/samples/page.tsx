import { ContentPage } from "@/components/content-page";
import { getServerDict } from "@/i18n/server";
import { AssetCards } from "@/components/asset-cards";
import { listAssets, type Asset } from "@/modules/assets/repo";

export const metadata = { title: "Sample pack — PrintHub" };

// Fallbacks shown before any sample is added in the admin panel (and in
// unconfigured local mode); each opens the download popup with the
// placeholder PDF.
function placeholderSamples(): Asset[] {
  const now = new Date().toISOString();
  return [
    {
      id: "placeholder-sample-1",
      kind: "sample",
      title: "Paper & finish sample pack",
      description:
        "Every paper stock and finish we print on — gloss, grain and weight in your own hands. Free for businesses and consumers.",
      category: "Paper",
      fileKey: null,
      fileName: null,
      fileSize: null,
      sortOrder: 0,
      active: true,
      updatedAt: now,
    },
    {
      id: "placeholder-sample-2",
      kind: "sample",
      title: "Large format & banner samples",
      description:
        "Vinyl, mesh and textile swatches with the actual print quality of our large format machines.",
      category: "Large format",
      fileKey: null,
      fileName: null,
      fileSize: null,
      sortOrder: 1,
      active: true,
      updatedAt: now,
    },
  ];
}

export default async function SamplesPage() {
  const { dict } = await getServerDict();
  const assets = await listAssets("sample");
  const shown = assets.length > 0 ? assets : placeholderSamples();

  return (
    <ContentPage kicker={dict.content.samples.kicker} title={dict.content.samples.title}>
      <p>{dict.content.samples.intro}</p>
      <div className="not-prose mt-8">
        <AssetCards assets={shown} strings={dict.content.samples.card} />
      </div>
      <p className="mt-8">
        <a href="mailto:samples@printhub.example" className="text-accent-ink underline">
          samples@printhub.example
        </a>{" "}{dict.content.samples.outro}
      </p>
    </ContentPage>
  );
}
