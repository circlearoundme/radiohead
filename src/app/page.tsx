import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Reveal } from "@/components/reveal";
import { QuickEstimate } from "@/components/quick-estimate";
import { Faq } from "@/components/faq";
import { ProductArt } from "@/components/product-art";
import { getProducts } from "@/modules/catalog/repo";
import { fromPrice, products as staticProducts } from "@/modules/catalog/products";
import { quoteProduct } from "@/modules/pricing/quote";
import { maxFileSizeMb } from "@/modules/files/tus-upload";
import { familyColor } from "@/modules/catalog/family";
import { cn } from "@/lib/utils";
import { jsonLd } from "@/lib/json-ld";
import { formatPrice, interpolate } from "@/i18n/format";
import { productName } from "@/i18n/catalog";
import { getServerDict } from "@/i18n/server";
import type { Dict } from "@/i18n/en";
import type { Locale } from "@/i18n";
import { cspNonce } from "@/lib/nonce";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
    languages: { en: "/", lt: "/lt" },
  },
};

function getStaticProduct(slug: string) {
  return staticProducts.find((p) => p.slug === slug) ?? null;
}

function Kicker({
  children,
  dark,
}: {
  children: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-2.5 font-label text-xs uppercase tracking-[0.06em]",
        dark ? "text-band-kicker" : "text-muted-foreground",
      )}
    >
      <span className="inline-block size-[9px] bg-accent" />
      {children}
    </p>
  );
}

function AccentHeading({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const text = typeof children === "string" ? children : null;
  return (
    <h2 className={className}>
      {children}
      {text && /[.?!]$/.test(text.trim()) ? null : (
        <span className="text-accent-ink">.</span>
      )}
    </h2>
  );
}

function Ticker({ items }: { items: string[] }) {
  const group = [...items, ...items];
  return (
    <div className="ticker overflow-hidden border-b border-border py-4">
      <div className="ticker-track">
        {group.map((item, i) => (
          <span
            key={`${item}-${i}`}
            aria-hidden={i >= items.length}
            className="flex items-center gap-8 whitespace-nowrap pr-8 font-display text-xl font-bold uppercase tracking-[0.02em]"
          >
            {item}
            <span className="text-sm text-accent-ink">✳</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function ProductCard({
  slug,
  name,
  tagline,
  price,
  featured,
  index,
  imageUrl,
  locale,
  dict,
}: {
  slug: string;
  name: string;
  tagline: string;
  price: number;
  featured?: boolean;
  index: number;
  imageUrl?: string | null;
  locale: Locale;
  dict: Dict;
}) {
  const family = familyColor(slug);
  return (
    <Link
      href={`/products/${slug}/order`}
      className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface p-8 transition-[translate,transform,border-color,box-shadow,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-[0_18px_36px_-18px_rgba(20,18,14,0.18)]"
      style={{ borderColor: undefined }}
    >
      <span
        className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100"
        style={{ background: family.fg }}
      />
      <span className="relative flex h-28 items-center justify-center border-b border-border bg-muted/40" style={{ background: family.soft }}>
        {imageUrl ? (
          // Admin-entered image URLs can be any host, so the image is
          // served unoptimized (no remotePatterns allowlist needed);
          // lazy-loading and layout stability still apply.
          <Image
            src={imageUrl}
            alt={name}
            fill
            sizes="(min-width: 1024px) 340px, 100vw"
            className="object-cover"
            unoptimized
          />
        ) : (
          <ProductArt slug={slug} className="h-24 w-24 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110" />
        )}
      </span>
      <span
        className="mt-5 font-label text-xs uppercase tracking-[0.06em]"
        style={{ color: family.fg }}
      >
        /{String(index + 1).padStart(2, "0")}
      </span>
      <h3
        className={cn(
          "mt-1 font-display font-bold tracking-tight transition-colors duration-300",
          featured ? "text-3xl" : "text-2xl",
        )}
        style={{ transition: "color 0.3s" }}
      >
        {name}
      </h3>
      <p className="mt-2 text-muted-foreground transition-colors duration-300 group-hover:text-foreground">{tagline}</p>
      <p className="mt-auto pt-6 text-sm text-muted-foreground">
        {dict.landing.from}{" "}
        <span className="font-semibold text-foreground">
          {formatPrice(price, locale)}
        </span>{" "}
        {dict.landing.perPiece}
      </p>
      <span
        className="mt-3 flex items-center gap-2 text-sm font-semibold opacity-0 transition-[translate,opacity] duration-400 ease-out group-hover:translate-x-1 group-hover:opacity-100"
        style={{ color: family.fg }}
      >
        {dict.landing.configure}
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}

function PaperStack({ locale, dict }: { locale: Locale; dict: Dict }) {
  const product = getStaticProduct("flyers");
  const quote = product
    ? quoteProduct(product, {
        quantity: 250,
        size: "a5",
        options: Object.fromEntries(
          product.optionGroups.map((g) => [g.name, g.options[0].value]),
        ),
      })
    : null;
  return (
    <div className="relative mx-auto hidden h-96 w-72 sm:block">
      <div
        className="animate-fade-up absolute inset-0 border border-border bg-surface"
        style={{ animationDelay: "0.3s" }}
      />
      <div
        className="animate-fade-up absolute inset-0 translate-x-3 translate-y-3 rotate-3 border border-border bg-surface"
        style={{ animationDelay: "0.4s" }}
      />
      <div
        className="animate-fade-up absolute inset-0 -translate-x-2 translate-y-6 -rotate-2 bg-accent-soft"
        style={{ animationDelay: "0.2s" }}
      />
      <div
        className="animate-fade-up absolute inset-0 flex flex-col justify-between border border-border bg-surface p-6"
        style={{ animationDelay: "0.5s" }}
      >
        <div>
          <p className="font-display text-2xl font-bold">A5 {dict.products.flyers}</p>
          <p className="text-sm text-muted-foreground">{dict.landing.paperCardQty}</p>
        </div>
        <div className="space-y-2">
          <div className="h-2 w-3/4 bg-muted" />
          <div className="h-2 w-1/2 bg-muted" />
          <div className="h-2 w-2/3 bg-muted" />
        </div>
        <div className="flex items-center justify-between">
          <span className="font-label text-xs uppercase tracking-[0.06em] text-muted-foreground">
            {dict.landing.paperCardTotal}
          </span>
          <span className="font-display text-xl font-bold text-accent-ink">
            {quote ? formatPrice(quote.totalCents, locale) : formatPrice(2500, locale)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  const nonce = await cspNonce();
  const { locale, dict } = await getServerDict();
  const faq = dict.landing.faq.map((f) => ({
    q: f.q,
    a: interpolate(f.a, { max: maxFileSizeMb() }),
  }));
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  const products = await getProducts(locale);
  const [featured, ...rest] = products;

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />

      <main>
        <section className="relative overflow-hidden border-b border-border">
          <div className="hero-grid absolute inset-0" aria-hidden />
          <div className="relative grid items-center gap-12 py-16 sm:grid-cols-[1.2fr_1fr] sm:py-36">
            <div>
              <div className="animate-fade-up">
                <Kicker>{dict.landing.kicker}</Kicker>
              </div>
              <h1
                className="animate-fade-up mt-6 font-display text-[clamp(2.9rem,7.4vw,6.1rem)] font-bold leading-[0.99] tracking-[-0.045em]"
                style={{ animationDelay: "0.1s" }}
              >
                {dict.landing.title.replace(".", "")}<span className="text-accent-ink">.</span>
              </h1>
              <p
                className="animate-fade-up mt-7 max-w-[56ch] text-lg text-muted-foreground"
                style={{ animationDelay: "0.2s" }}
              >
                {dict.landing.sub}
              </p>
              <div
                className="animate-fade-up mt-10 flex flex-wrap gap-3"
                style={{ animationDelay: "0.3s" }}
              >
                <Link
                  href="/order"
                  className="btn-lift group inline-flex items-center gap-2 border border-transparent bg-accent px-7 py-3.5 font-semibold text-accent-on hover:border-foreground hover:bg-foreground hover:text-background"
                >
                  {dict.landing.ctaPrimary}
                  <ArrowRight className="size-4 transition-transform duration-500 ease-out group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/orders/demo"
                  className="btn-lift border border-border px-7 py-3.5 font-semibold hover:border-foreground"
                >
                  {dict.landing.ctaSecondary}
                </Link>
              </div>
              <p
                className="animate-fade-up mt-5 text-sm text-muted-foreground"
                style={{ animationDelay: "0.4s" }}
              >
                {dict.landing.heroNote}
              </p>
            </div>
            <div className="relative">
              <p
                className="animate-fade-up absolute -top-6 right-2 z-10 rotate-2 font-label text-xs text-accent-ink sm:-top-7 sm:right-6"
                style={{ animationDelay: "0.5s" }}
                aria-hidden
              >
                {dict.landing.heroCardNote}
              </p>
              <PaperStack locale={locale} dict={dict} />
            </div>
          </div>
        </section>

        <Ticker items={products.map((p) => productName(dict, p.slug, p.name))} />

        <section className="border-b border-border py-12 sm:py-20">
          <div className="grid gap-8 sm:grid-cols-[230px_1fr]">
            <Reveal>
              <div>
                <span className="font-label text-sm text-accent-ink">/02</span>
              </div>
            </Reveal>
            <Reveal>
              <QuickEstimate products={products} />
            </Reveal>
          </div>
        </section>

        <section className="border-b border-border py-14 sm:py-24">
          <div className="grid gap-10 sm:grid-cols-[230px_1fr]">
            <Reveal>
              <div>
                <span className="font-label text-sm text-accent-ink">/03</span>
                <Kicker>{dict.landing.productsKicker}</Kicker>
              </div>
            </Reveal>
            <div>
              <Reveal>
                <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                  {dict.landing.productsTitle}
                </AccentHeading>
              </Reveal>
              <div className="mt-12 grid gap-4 sm:grid-cols-2">
                <Reveal delay={0.05}>
                  <ProductCard
                    slug={featured.slug}
                    name={productName(dict, featured.slug, featured.name)}
                    tagline={featured.tagline}
                    price={fromPrice(featured)}
                    featured
                    index={0}
                    imageUrl={featured.imageUrl}
                    locale={locale}
                    dict={dict}
                  />
                </Reveal>
                {rest.map((p, i) => (
                  <Reveal key={p.slug} delay={0.05 * (i + 1)}>
                    <ProductCard
                      slug={p.slug}
                      name={productName(dict, p.slug, p.name)}
                      tagline={p.tagline}
                      price={fromPrice(p)}
                      index={i + 1}
                      imageUrl={p.imageUrl}
                      locale={locale}
                      dict={dict}
                    />
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-border py-14 sm:py-24">
          <div className="grid gap-10 sm:grid-cols-[230px_1fr]">
            <Reveal>
              <div>
                <span className="font-label text-sm text-accent-ink">/04</span>
              </div>
            </Reveal>
            <div>
              <Reveal>
                <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                  {dict.landing.processTitle}
                </AccentHeading>
              </Reveal>
              <ol className="mt-12">
                {dict.landing.process.map((s, i) => (
                  <Reveal key={s.name} delay={i * 0.06}>
                    <li className="group relative grid grid-cols-[70px_1fr] items-baseline gap-6 border-t border-border py-7 transition-[padding,background-color] duration-500 ease-out hover:pl-3 last:border-b">
                      <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 w-[3px] origin-top scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-y-100"
                      />
                      <span className="font-label text-sm text-accent-ink transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3 className="font-display text-xl font-bold tracking-tight transition-colors duration-300 group-hover:text-accent-ink">
                          {s.name}
                        </h3>
                        <p className="mt-1 text-muted-foreground transition-colors duration-300 group-hover:text-foreground">
                          {s.text}
                        </p>
                      </div>
                    </li>
                  </Reveal>
                ))}
              </ol>
            </div>
          </div>
        </section>
        <section className="border-b border-border py-14 sm:py-24">
          <div className="grid gap-10 sm:grid-cols-[230px_1fr]">
            <Reveal>
              <div>
                <span className="font-label text-sm text-accent-ink">/05</span>
              </div>
            </Reveal>
            <div>
              <Reveal>
                <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                  {dict.landing.questionsTitle}
                </AccentHeading>
              </Reveal>
              <Reveal delay={0.1}>
                <div className="mt-10">
                  <script
                    type="application/ld+json"
                    nonce={nonce}
                    dangerouslySetInnerHTML={{ __html: jsonLd(faqSchema) }}
                  />
                  <Faq faq={faq} />
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      </main>

      <footer className="-mx-2 rounded-card bg-foreground px-6 py-14 text-background sm:px-12 sm:py-24">
        <Reveal>
          <div>
            <Kicker dark>{dict.landing.contactKicker}</Kicker>
            <h2 className="mt-6 font-display text-[clamp(2.6rem,6vw,5rem)] font-bold leading-[1.02] tracking-[-0.04em]">
              {dict.landing.contactTitle.replace("?", "")}<span className="text-accent-ink">?</span>
            </h2>
            <p className="mt-6 max-w-[52ch] text-[1.05rem] text-band-body">
              {dict.landing.contactText}
            </p>
            <a
              href="mailto:info@printhub.lt"
              className="mt-8 inline-block border-b-2 border-transparent py-2 font-display text-[clamp(1.35rem,3.4vw,2.5rem)] font-bold tracking-tight text-accent-ink transition-colors duration-300 hover:border-accent hover:text-background"
            >
              info@printhub.lt
            </a>
          </div>
        </Reveal>
        <div className="mt-12 flex flex-wrap gap-x-6 gap-y-2 font-label text-xs uppercase tracking-[0.07em] text-band-label">
          {[
            ["/samples", dict.content.footer.samples],
            ["/templates", dict.content.footer.templates],
            ["/legal/imprint", dict.content.footer.imprint],
            ["/legal/privacy", dict.content.footer.privacy],
            ["/legal/terms", dict.content.footer.terms],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="transition-colors duration-300 hover:text-accent-ink">
              {label}
            </Link>
          ))}
        </div>
      </footer>
    </div>
  );
}
