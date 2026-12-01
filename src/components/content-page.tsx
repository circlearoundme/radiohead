import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Reveal } from "@/components/reveal";

const footerLinks = [
  { href: "/samples", label: "Samples" },
  { href: "/templates", label: "Templates" },
  { href: "/legal/imprint", label: "Imprint" },
  { href: "/legal/privacy", label: "Privacy" },
  { href: "/legal/terms", label: "Terms" },
];

export function ContentPage({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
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
        {footerLinks.map((l) => (
          <Link key={l.href} href={l.href} className="min-h-11 flex items-center hover:text-foreground">
            {l.label}
          </Link>
        ))}
      </footer>
    </div>
  );
}
