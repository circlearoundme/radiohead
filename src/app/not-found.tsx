import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Reveal } from "@/components/reveal";
import { ArrowRight } from "lucide-react";
import { getServerDict } from "@/i18n/server";

// Until this file existed, a wrong link rendered Next's built-in 404 — an
// English page ("This page could not be found") inside a Lithuanian layout, on
// the URL a customer is most likely to reach while a campaign link is in the
// wild. It is a server component, so the dictionary comes from the request.
export default async function NotFound() {
  const { locale, dict } = await getServerDict();

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <main className="py-20 sm:py-28">
        <Reveal>
          <p className="flex items-center gap-2 font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            <span className="size-[9px] bg-accent" />
            {dict.notFound.kicker}
          </p>
          <h1 className="mt-4 max-w-[24ch] font-display text-4xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            {dict.notFound.title}
            <span className="text-accent-ink">.</span>
          </h1>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="mt-6 max-w-[56ch] text-[15px] leading-relaxed text-muted-foreground">
            {dict.notFound.text}
          </p>
          <Link
            href="/order"
            className="mt-8 inline-flex min-h-11 items-center gap-2 bg-accent px-5 py-3 font-label text-xs uppercase tracking-[0.06em] text-accent-foreground transition-[background-color] duration-300 hover:bg-accent-ink"
          >
            {dict.notFound.cta}
            <ArrowRight className="size-4" />
          </Link>
        </Reveal>
      </main>
    </div>
  );
}
