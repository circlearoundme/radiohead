import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { getProducts } from "@/modules/catalog/repo";
import { fromPrice } from "@/modules/catalog/products";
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
          <div className="relative grid items-center gap-12 py-28 sm:grid-cols-[1.2fr_1fr] sm:py-36">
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
                Configure a product, see the price while you pick, upload your
                PDF, and follow the order through the press yourself.
              </p>
              <div
                className="animate-fade-up mt-10 flex flex-wrap gap-3"
                style={{ animationDelay: "0.3s" }}
              >
                <Link
                  href="/order"
                  className="border border-transparent bg-foreground px-7 py-3.5 font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-white"
                >
                  Configure a print job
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

        <section className="border-b border-border py-24">
          <div className="grid gap-10 sm:grid-cols-[230px_1fr]">
            <div>
              <span className="font-mono text-sm text-accent">/01</span>
              <Kicker>Products</Kicker>
            </div>
            <div>
              <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                What are you printing?
              </AccentHeading>
              <div className="mt-12 grid gap-4 sm:grid-cols-2">
                <Link
                  href={`/products/${featured.slug}/order`}
                  className="animate-fade-up group flex flex-col rounded-card border border-border bg-surface p-8 transition-all duration-300 hover:-translate-y-1.5 hover:border-foreground"
                >
                  <span className="font-mono text-xs text-accent">/01</span>
                  <h3 className="mt-1 font-display text-3xl font-bold tracking-tight group-hover:text-accent">
                    {featured.name}
                  </h3>
                  <p className="mt-2 text-muted-foreground">{featured.tagline}</p>
                  <p className="mt-auto pt-6 text-sm text-muted-foreground">
                    from{" "}
                    <span className="font-semibold text-foreground">
                      {formatPrice(fromPrice(featured))}
                    </span>{" "}
                    per piece
                  </p>
                </Link>
                {rest.map((p, i) => (
                  <Link
                    key={p.slug}
                    href={`/products/${p.slug}/order`}
                    className="animate-fade-up group flex flex-col rounded-card border border-border bg-surface p-8 transition-all duration-300 hover:-translate-y-1.5 hover:border-foreground"
                    style={{ animationDelay: `${0.05 * (i + 1)}s` }}
                  >
                    <h3 className="font-display text-2xl font-bold tracking-tight group-hover:text-accent">
                      {p.name}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>
                    <p className="mt-auto pt-4 text-sm text-muted-foreground">
                      from{" "}
                      <span className="font-semibold text-foreground">
                        {formatPrice(fromPrice(p))}
                      </span>{" "}
                      per piece
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-border py-24">
          <div className="grid gap-10 sm:grid-cols-[230px_1fr]">
            <div>
              <span className="font-mono text-sm text-accent">/02</span>
              <Kicker>Process</Kicker>
            </div>
            <div>
              <AccentHeading className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-bold leading-[1.05] tracking-[-0.035em]">
                What happens after you order
              </AccentHeading>
              <ol className="mt-12">
                {statuses.map((s, i) => (
                  <li
                    key={s.name}
                    className="animate-fade-up grid grid-cols-[70px_1fr] items-baseline gap-6 border-t border-border py-7 transition-all duration-300 hover:pl-3 last:border-b"
                    style={{ animationDelay: `${i * 0.08}s` }}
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
                ))}
              </ol>
            </div>
          </div>
        </section>
      </main>

      <footer className="-mx-2 rounded-card bg-foreground px-8 py-20 text-background sm:px-12 sm:py-24">
        <div className="mx-auto max-w-[1120px]">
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
            className="mt-8 inline-block border-b-2 border-transparent font-display text-[clamp(1.35rem,3.4vw,2.5rem)] font-bold tracking-tight text-accent transition-colors duration-300 hover:border-accent hover:text-white"
          >
            hello@printhub.example
          </a>
        </div>
      </footer>
    </div>
  );
}
