import Link from "next/link";
import { ArrowRight, Clock, FileCheck, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const steps = [
  { title: "Configure", text: "Pick a product and options. See the price update instantly." },
  { title: "Upload", text: "Drop in your PDF. We check it right in your browser." },
  { title: "Order", text: "Pay by card or on invoice. Track it from received to ready." },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-6">
      <section className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="animate-fade-up text-sm tracking-widest text-muted-foreground uppercase">
          Printing, simply handled
        </p>
        <h1
          className="animate-fade-up mt-4 text-5xl font-medium tracking-tight sm:text-6xl"
          style={{ animationDelay: "0.1s" }}
        >
          Print products,
          <span className="text-accent"> priced in seconds.</span>
        </h1>
        <p
          className="animate-fade-up mt-6 max-w-xl text-muted-foreground"
          style={{ animationDelay: "0.2s" }}
        >
          Instant quotes, in-browser PDF checks, and calm, transparent order
          tracking. Built for businesses, open to everyone.
        </p>
        <div
          className="animate-fade-up mt-10 flex gap-4"
          style={{ animationDelay: "0.3s" }}
        >
          <Link
            href="/order"
            className={`${buttonVariants({ size: "lg" })} group`}
          >
            Start an order
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link
            href="/orders/demo"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Track an order
          </Link>
        </div>
      </section>

      <section className="grid gap-4 pb-24 sm:grid-cols-3">
        {steps.map((s, i) => (
          <div
            key={s.title}
            className="animate-fade-up rounded-2xl border border-border bg-card p-6"
            style={{ animationDelay: `${0.4 + i * 0.15}s` }}
          >
            <span className="text-accent">0{i + 1}</span>
            <h2 className="mt-2 font-medium">{s.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap gap-8 border-t border-border py-12 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Clock className="size-4 text-accent" /> Quotes in real time
        </span>
        <span className="inline-flex items-center gap-2">
          <FileCheck className="size-4 text-accent" /> PDF.js prepress checks
        </span>
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="size-4 text-accent" /> Secure Stripe payments
        </span>
      </section>
    </main>
  );
}
