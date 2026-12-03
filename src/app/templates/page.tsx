import { ContentPage } from "@/components/content-page";
import { getServerDict } from "@/i18n/server";


export const metadata = { title: "Templates — PrintHub" };

export default async function TemplatesPage() {
  const { dict } = await getServerDict();
  return (
    <ContentPage kicker={dict.content.templates.kicker} title={dict.content.templates.title}>
      <p>{dict.content.templates.intro}</p>
      <div className="mt-8 space-y-4">
        {dict.content.templates.items.map(([title, spec]) => (
          <div key={title} className="rounded-card border border-border bg-surface p-5">
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="mt-1 text-xs">{spec}</p>
          </div>
        ))}
      </div>
      <p className="mt-8">
        <a href="mailto:templates@printhub.example" className="text-accent-ink underline">
          templates@printhub.example
        </a>{" "}{dict.content.templates.outro}
      </p>
    </ContentPage>
  );
}
