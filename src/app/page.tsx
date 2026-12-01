import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { getProducts } from "@/modules/catalog/repo";
import { fromPrice } from "@/modules/catalog/products";
import { formatPrice } from "@/lib/utils";


const statuses = [
  { name: "Received", text: "We confirm your order and file by email." },
  { name: "Prepress check", text: "A human checks bleed, resolution and colour." },
  { name: "Proof approval", text: "You approve a proof before anything prints." },
  { name: "Printing", text: "The presses run. You get no surprises here." },
  { name: "Ready", text: "Collected from us, or shipped to your door." },
];

function PaperStack() {
  return (
    <div className="relative mx-auto h-80 w-64 sm:h-96 sm:w-72">
      <div
        className="animate-fade-up absolute inset-0 rounded-xl border border-border bg-card shadow-sm"
        style={{ animationDelay: "0.3s" }}
      />
      <div
        className="animate-fade-up absolute inset-0 translate-x-3 translate-y-3 rotate-3 rounded-xl border border-border bg-card shadow-sm"
        style={{ animationDelay: "0.4s" }}
      />
      <div
        className="animate-fade-up absolute inset-0 -translate-x-2 translate-y-6 -rotate-2 rounded-xl bg-accent-soft"
        style={{ animationDelay: "0.2s" }}
      />
      <div
        className="animate-fade-up absolute inset-0 flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-sm"
        style={{ animationDelay: "0.5s" }}
      >
        <div>
          <p className="font-display text-2xl">A5 flyers</p>
          <p className="text-sm text-muted-foreground">135 g silk · 250 pcs</p>
        </div>
        <div className="space-y-2">
          <div className="h-2 w-3/4 rounded-full bg-muted" />
          <div className="h-2 w-1/2 rounded-full bg-muted" />
          <div className="h-2 w-2/3 rounded-full bg-muted" />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Total</span>
          <span className="font-medium text-accent">€35.00</span>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  const products = await getProducts();
  const [featured, ...rest] = products;

  return (
    <div className="mx-auto max-w-5xl px-6">
      <SiteHeader />

      <main>
        <section className="grid items-center gap-12 py-16 sm:grid-cols-2 sm:py-24">
          <div>
            <h1 className="animate-fade-up font-display text-5xl leading-tight sm:text-6xl">
              Print that arrives
              <br />
              when <span className="text-accent">promised.</span>
            </h1>
            <p
              className="animate-fade-up mt-6 max-w-md text-lg text-muted-foreground"
              style={{ animationDelay: "0.1s" }}
            >
              Configure a product, see the price while you pick, upload your
              PDF, and follow the order through the press yourself.
            </p>
            <div
              className="animate-fade-up mt-10"
              style={{ animationDelay: "0.2s" }}
            >
              <Link
                href="/order"
                className="inline-block rounded-full bg-accent px-8 py-3 text-white transition-all duration-300 hover:scale-105 hover:shadow-lg hover:shadow-accent/25"
              >
                Configure a print job
              </Link>
            </div>
          </div>
          <PaperStack />
        </section>

        <section className="py-16">
          <h2 className="font-display text-4xl">What are you printing?</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <Link
              href={`/order/${featured.slug}`}
              className="animate-fade-up group rounded-2xl border border-border bg-card p-8 transition-all duration-300 hover:border-accent hover:shadow-lg hover:shadow-accent/10"
            >
              <span className="text-sm text-muted-foreground">Most ordered</span>
              <h3 className="mt-1 font-display text-3xl group-hover:text-accent">
                {featured.name}
              </h3>
              <p className="mt-2 text-muted-foreground">{featured.tagline}</p>
              <p className="mt-6 text-sm text-muted-foreground">
                from{" "}
                <span className="font-medium text-foreground">
                  {formatPrice(fromPrice(featured))}
                </span>{" "}
                per piece
              </p>
            </Link>
            {rest.map((p, i) => (
              <Link
                key={p.slug}
                href={`/order/${p.slug}`}
                className="animate-fade-up group rounded-2xl border border-border bg-card p-8 transition-all duration-300 hover:border-accent"
                style={{ animationDelay: `${0.05 * (i + 1)}s` }}
              >
                <h3 className="font-display text-2xl group-hover:text-accent">
                  {p.name}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>
                <p className="mt-4 text-sm text-muted-foreground">
                  from{" "}
                  <span className="font-medium text-foreground">
                    {formatPrice(fromPrice(p))}
                  </span>{" "}
                  per piece
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className="border-t border-border py-16">
          <h2 className="font-display text-4xl">
            What happens after you order
          </h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-5">
            {statuses.map((s, i) => (
              <li key={s.name} className="animate-fade-up" style={{ animationDelay: `${i * 0.08}s` }}>
                <span className="font-display text-2xl text-accent">
                  {i + 1}
                </span>
                <h3 className="mt-1 font-medium">{s.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-border py-8 text-sm text-muted-foreground">
        <span>PrintHub. Printing, simply handled.</span>
        <span>
          Questions before ordering? Write to{" "}
          <a className="text-accent" href="mailto:hello@printhub.example">
            hello@printhub.example
          </a>
        </span>
      </footer>
    </div>
  );
}
