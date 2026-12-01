import { ContentPage } from "@/components/content-page";

export const metadata = { title: "Templates — PrintHub" };

export default function TemplatesPage() {
  return (
    <ContentPage kicker="Templates" title="Start from a correct file">
      <p>
        Most reprints happen because the file was set up slightly wrong. Our
        templates carry the right trim size, bleed and quiet zone, so your
        artwork passes the prepress check on the first try.
      </p>
      <div className="mt-8 space-y-4">
        {[
          ["Flyers & postcards", "A6, A5, A4 · 3 mm bleed · CMYK · 300 dpi"],
          ["Business cards", "85 × 55 mm · 3 mm bleed · 400 dpi · quiet zone 4 mm"],
          ["Stickers", "Rectangular and die-cut · 2 mm bleed · vector outlines"],
          ["Banners & posters", "Scaled 1:10 · 5 mm bleed · keep text 50 mm from edges"],
        ].map(([title, spec]) => (
          <div key={title} className="rounded-card border border-border bg-surface p-5">
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="mt-1 text-xs">{spec}</p>
          </div>
        ))}
      </div>
      <p className="mt-8">
        Ask for a template pack at{" "}
        <a href="mailto:templates@printhub.example" className="text-accent underline">
          templates@printhub.example
        </a>{" "}
        and we reply with the files for your exact product and size.
      </p>
    </ContentPage>
  );
}
