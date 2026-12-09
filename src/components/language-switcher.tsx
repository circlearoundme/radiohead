"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALES, type Locale } from "@/i18n/index";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  async function switchTo(next: Locale) {
    if (next === locale) return;
    // Remember the choice for bare-path visits...
    await fetch("/api/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    });
    // ...and navigate to the crawlable locale URL: /lt/<path> for LT,
    // the bare path for EN.
    const bare = pathname.replace(/^\/lt(?=\/|$)/, "") || "/";
    startTransition(() => router.push(next === "lt" ? `/lt${bare}` : bare));
  }

  return (
    <div
      className="flex items-center border border-border font-label text-[11px] uppercase tracking-[0.06em]"
      role="group"
      aria-label="Language"
    >
      {LOCALES.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => switchTo(l.code)}
          disabled={pending}
          aria-current={l.code === locale}
          className={cn(
            "min-h-11 min-w-11 px-2 transition-colors duration-200",
            l.code === locale
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
