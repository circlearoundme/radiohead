import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { getServerDict } from "@/i18n/server";
import { Reveal } from "@/components/reveal";


const footerLinkHrefs = [
  ["/samples", "samples"],
  ["/templates", "templates"],
  ["/legal/imprint", "imprint"],
  ["/legal/privacy", "privacy"],
  ["/legal/terms", "terms"],
] as const;

export async function ContentPage({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  const { locale, dict } = await getServerDict();
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader dict={dict.header} locale={locale} />
      <main className="py-14 sm:py-20">
        <Reveal>
          <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">
            <span className="size-[9px] bg-accent" />
            {kicker}
          </p>
          <h1 className="mt-4 max-w-[22ch] font-display text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            {title}
            <span className="text-accent">.</span>
          </h1>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-10 max-w-[64ch] space-y-6 text-[15px] leading-relaxed text-muted-foreground">
            {children}
          </div>
        </Reveal>
      </main>
      <footer className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border py-8 font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">
        {footerLinkHrefs.map(([href, key]) => (
          <Link key={href} href={href} className="min-h-11 flex items-center transition-colors duration-300 hover:text-foreground">
            {dict.content.footer[key]}
          </Link>
        ))}
      </footer>
    </div>
  );
}
