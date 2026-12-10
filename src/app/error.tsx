"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useDict } from "@/i18n/context";

// The route error boundary. Before this file existed, a thrown error in any
// server component rendered Next's built-in screen: English, no shell, no way
// back into the site. That is the one state where a visitor is already confused
// and gets the least help.
//
// It renders inside the root layout, so the dictionary provider is above it.
// The fallback matters anyway: `useDict` returns an empty object when no
// provider is in scope, and an error page that throws while looking up its own
// copy would replace a recoverable error with a blank screen.
const FALLBACK = {
  kicker: "Error",
  title: "This page did not print",
  text: "Something failed while rendering it. Your order and your files are untouched. Try again, or start from the catalogue.",
  retry: "Try again",
  home: "Back to the catalogue",
};

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { dict } = useDict();
  const copy = dict.errors ?? FALLBACK;

  useEffect(() => {
    // Sentry's client hook picks this up when a DSN is configured; this line is
    // what makes the same failure visible in the browser console without it.
    console.error("Route error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex w-[min(1120px,100%-2.5rem)] flex-col justify-center py-24">
      <p className="font-label text-xs uppercase tracking-[0.14em] text-accent-ink">
        {copy.kicker}
      </p>
      <h1 className="mt-4 font-display text-[clamp(2rem,6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.035em]">
        {copy.title}
        <span className="text-accent-ink">.</span>
      </h1>
      <p className="mt-4 max-w-[52ch] text-muted-foreground">{copy.text}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 items-center border border-foreground bg-foreground px-5 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e]"
        >
          {copy.retry}
        </button>
        <Link
          href="/order"
          className="inline-flex min-h-11 items-center border border-border px-5 text-sm font-semibold transition-colors duration-300 hover:border-accent hover:text-accent-ink"
        >
          {copy.home}
        </Link>
      </div>
      {error.digest && (
        <p className="mt-8 font-label text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
          {error.digest}
        </p>
      )}
    </main>
  );
}
