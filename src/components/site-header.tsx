import Link from "next/link";
import { cn } from "@/lib/utils";
import { AccountLink } from "@/components/account-link";
import { NavDrawer } from "@/components/nav-drawer";
import type { Locale } from "@/i18n/index";

export function SiteHeader({
  locale,
  className,
}: {
  locale: Locale;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-50 -mx-5 border-b border-border bg-background/80 px-5 backdrop-blur-xl",
        className,
      )}
    >
      <div className="flex h-[68px] items-center justify-between gap-4">
        <Link
          href="/"
          className="flex min-h-11 items-center font-display text-lg font-bold tracking-tight"
        >
          Print<span className="text-accent-ink">Hub</span>
        </Link>
        <nav className="flex items-center gap-5 lg:gap-7">
          {/* All navigation lives in the drawer (every breakpoint): the
              burger opens a right-side slide-out with the order CTA, the
              nav links, account/admin links, and the theme + language
              toggles. The account link also stays in the bar on desktop
              for one-tap access. */}
          <span className="hidden items-center gap-5 sm:flex">
            <AccountLink />
          </span>
          <NavDrawer locale={locale} />
        </nav>
      </div>
    </header>
  );
}
