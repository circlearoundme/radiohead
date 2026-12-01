import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { Reveal } from "@/components/reveal";
import { QuickEstimate } from "@/components/quick-estimate";
import { Faq } from "@/components/faq";
import { ProductArt } from "@/components/product-art";
import { getProducts } from "@/modules/catalog/repo";
import { fromPrice } from "@/modules/catalog/products";
import { familyColor } from "@/modules/catalog/family";
import { formatPrice, cn } from "@/lib/utils";

const statuses = [
  { name: "Paid, on hold", text: "Your card is authorized, not charged yet." },
  { name: "Proof sent", text: "We upload a proof of your job for review." },
  { name: "Proof approved", text: "You approve, and only then the payment is captured." },
  { name: "Prepress check", text: "A human checks bleed, resolution and colour." },
  { name: "Printing", text: "The presses run. You get no surprises here." },
  { name: "Ready", text: "Collected from us, or shipped to your door." },
];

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
        "flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.16em]",
        dark ? "text-[#9b968a]" : "text-muted-foreground",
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
  return (
    <h2 className={className}>
      {children}
      <span className="text-accent">.</span>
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
            className="flex items-center gap-8 whitespace-nowrap pr-8 font-display text-xl font-bold uppercase tracking-[0.02em]"
          >
            {item}
            <span className="text-sm text-accent">✳</span>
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
}: {
  slug: string;
  name: string;
  tagline: string;
  price: number;
  featured?: boolean;
  index: number;
  imageUrl?: string | null;
}) {
  const family = familyColor(slug);
  return (
    <Link
      href={`/products/${slug}/order`}
      className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface p-8 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1.5"
      style={{ borderColor: undefined }}
    >
      <span
        className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100"
        style={{ background: family.fg }}
      />
      <span className="flex h-28 items-center justify-center border-b border-border bg-muted/40" style={{ background: family.soft }}>
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          <ProductArt slug={slug} className="h-24 w-24 transition-transform duration-300 group-hover:scale-110" />
        )}
      </span>
      <span
        className="mt-5 font-mono text-xs uppercase tracking-[0.14em]"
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
      <p className="mt-2 text-muted-foreground">{tagline}</p>
      <p className="mt-auto pt-6 text-sm text-muted-foreground">
        from{" "}
        <span className="font-semibold text-foreground">
          {formatPrice(price)}
        </span>{" "}
        per piece
      </p>
      <span
        className="mt-3 flex items-center gap-2 text-sm font-semibold opacity-0 transition-[transform,opacity] duration-300 group-hover:translate-x-1 group-hover:opacity-100"
        style={{ color: family.fg }}
      >
        Configure
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}

function PaperStack() {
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
          <p className="font-display text-2xl font-bold">A5 flyers</p>
          <p className="text-sm text-muted-foreground">135 g silk · 250 pcs</p>
        </div>
        <div className="space-y-2">
          <div className="h-2 w-3/4 bg-muted" />
          <div className="h-2 w-1/2 bg-muted" />
          <div className="h-2 w-2/3 bg-muted" />
        </div>
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Total
          </span>
          <span className="font-display text-xl font-bold text-accent">€35.00</span>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  const products = await getProducts();
  const [featured, ...rest] = products;

  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />

      <main>
        <section className="relative overflow-hidden border-b border-border">
          <div className="hero-grid absolute inset-0" aria-hidden />
          <div className="relative grid items-center gap-12 py-16 sm:grid-cols-[1.2fr_1fr] sm:py-36">
            <div>
              <div className="animate-fade-up">
                <Kicker>Incubator for print jobs</Kicker>
              </div>
              <h1
                className="animate-fade-up mt-6 font-display text-[clamp(2.9rem,7.4vw,6.1rem)] font-bold leading-[0.99] tracking-[-0.045em]"
                style={{ animationDelay: "0.1s" }}
              >
                Print that arrives when
                promised<span className="text-accent">.</span>
              </h1>
              <p
                className="animate-fade-up mt-7 max-w-[56ch] text-lg text-muted-foreground"
                style={{ animationDelay: "0.2s" }}
              >
                You already know what you want printed. Pick a product,
                watch the price update as you choose, upload your file, and
                follow the job to your door. Nothing is charged until you
                approve the proof.
              </p>
              <div
                className="animate-fade-up mt-10 flex flex-wrap gap-3"
                style={{ animationDelay: "0.3s" }}
              >
                <Link
                  href="/order"
                  className="group inline-flex items-center gap-2 border border-transparent bg-accent px-7 py-3.5 font-semibold text-white transition-colors duration-300 hover:border-foreground hover:bg-foreground"
                >
                  Configure a print job
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/orders/demo"
                  className="border border-border px-7 py-3.5 font-semibold transition-colors duration-300 hover:border-foreground"
                >
                  Track an order
                </Link>
              </div>
            </div>
            <PaperStack />
          </div>
        </section>

        <Ticker items={products.map((p) => p.name)} />

        <section className="border-b border-border py-12 sm:py-20">
          <div className="grid gap-8 sm:grid-cols-[230px_1fr]">
            <Reveal>
              <div>
                <span className="font-mono text-sm text-accent">/02</span>
                <Kicker>Instant estimate</Kicker>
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
                <span className="font-mono text-sm text-accent">/03</span>
                <Kicker>Products</Kicker>
              </div>
            </Reveal>
            <div>
              <Reveal>
                <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                  What are you printing?
                </AccentHeading>
              </Reveal>
              <div className="mt-12 grid gap-4 sm:grid-cols-2">
                <Reveal delay={0.05}>
                  <ProductCard
                    slug={featured.slug}
                    name={featured.name}
                    tagline={featured.tagline}
                    price={fromPrice(featured)}
                    featured
                    index={0}
                    imageUrl={featured.imageUrl}
                  />
                </Reveal>
                {rest.map((p, i) => (
                  <Reveal key={p.slug} delay={0.05 * (i + 1)}>
                    <ProductCard
                      slug={p.slug}
                      name={p.name}
                      tagline={p.tagline}
                      price={fromPrice(p)}
                      index={i + 1}
                      imageUrl={p.imageUrl}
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
                <span className="font-mono text-sm text-accent">/04</span>
                <Kicker>Process</Kicker>
              </div>
            </Reveal>
            <div>
              <Reveal>
                <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                  What happens after you order
                </AccentHeading>
              </Reveal>
              <ol className="mt-12">
                {statuses.map((s, i) => (
                  <Reveal key={s.name} delay={i * 0.06}>
                    <li
                      className="grid grid-cols-[70px_1fr] items-baseline gap-6 border-t border-border py-7 transition-[padding,background-color] duration-300 hover:pl-3 last:border-b"
                    >
                      <span className="font-mono text-sm text-accent">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3 className="font-display text-xl font-bold tracking-tight">
                          {s.name}
                        </h3>
                        <p className="mt-1 text-muted-foreground">{s.text}</p>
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
                <span className="font-mono text-sm text-accent">/05</span>
                <Kicker>Questions</Kicker>
              </div>
            </Reveal>
            <div>
              <Reveal>
                <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                  Everything people ask before their first order
                </AccentHeading>
              </Reveal>
              <Reveal delay={0.1}>
                <div className="mt-10">
                  <Faq />
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      </main>

      <footer className="-mx-2 rounded-card bg-foreground px-6 py-14 text-background sm:px-12 sm:py-24">
        <Reveal>
          <div>
            <Kicker dark>Contact</Kicker>
            <h2 className="mt-6 font-display text-[clamp(2.6rem,6vw,5rem)] font-bold leading-[1.02] tracking-[-0.04em]">
              Have something to print<span className="text-accent">?</span>
            </h2>
            <p className="mt-6 max-w-[52ch] text-[1.05rem] text-[#b7b2a6]">
              Tell us what you need made. We quote, we check, we print, we
              deliver.
            </p>
            <a
              href="mailto:hello@printhub.example"
              className="mt-8 inline-block border-b-2 border-transparent py-2 font-display text-[clamp(1.35rem,3.4vw,2.5rem)] font-bold tracking-tight text-accent transition-colors duration-300 hover:border-accent hover:text-white"
            >
              hello@printhub.example
            </a>
          </div>
        </Reveal>
        <div className="mt-12 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs uppercase tracking-[0.12em] text-[#8d8878]">
          {[
            ["/samples", "Samples"],
            ["/templates", "Templates"],
            ["/legal/imprint", "Imprint"],
            ["/legal/privacy", "Privacy"],
            ["/legal/terms", "Terms"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="hover:text-accent">
              {label}
            </Link>
          ))}
        </div>
      </footer>
    </div>
  );
}
