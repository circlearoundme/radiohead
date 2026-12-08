import { ContentPage } from "@/components/content-page";
import { getServerDict } from "@/i18n/server";
import { AssetCards } from "@/components/asset-cards";
import { listAssets, type Asset } from "@/modules/assets/repo";

export const metadata = { title: "Templates — PrintHub" };

// Fallbacks shown before any template is added in the admin panel (and in
// unconfigured local mode); each opens the download popup with the
// placeholder PDF.
function placeholderTemplates(): Asset[] {
  const now = new Date().toISOString();
  return [
    {
      id: "placeholder-template-1",
      kind: "template",
      title: "Flyer & postcard template (A5)",
      description:
        "A5 with 3 mm bleed, trim and quiet-zone marks, CMYK, 300 dpi — passes the prepress check on the first try.",
      category: "Flyers",
      fileKey: null,
      fileName: null,
      fileSize: null,
      sortOrder: 0,
      active: true,
      updatedAt: now,
    },
    {
      id: "placeholder-template-2",
      kind: "template",
      title: "Business card template (85 × 55 mm)",
      description:
        "85 × 55 mm, 3 mm bleed, 400 dpi, 4 mm quiet zone. Both sides in one file.",
      category: "Business cards",
      fileKey: null,
      fileName: null,
      fileSize: null,
      sortOrder: 1,
      active: true,
      updatedAt: now,
    },
  ];
}

export default async function TemplatesPage() {
  const { dict } = await getServerDict();
  const assets = await listAssets("template");
  const shown = assets.length > 0 ? assets : placeholderTemplates();

  return (
    <ContentPage kicker={dict.content.templates.kicker} title={dict.content.templates.title}>
      <p>{dict.content.templates.intro}</p>
      <div className="not-prose mt-8">
        <AssetCards assets={shown} strings={dict.content.templates.card} />
      </div>
      <p className="mt-8">
        <a href="mailto:hello@printhub.example" className="text-accent-ink underline">
          hello@printhub.example
        </a>{" "}{dict.content.templates.outro}
      </p>
    </ContentPage>
  );
}
