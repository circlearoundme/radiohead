import Link from "next/link";
import { cn } from "@/lib/utils";
import { AccountLink } from "@/components/account-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { MobileMenu } from "@/components/mobile-menu";
import type { Dict } from "@/i18n/en";
import type { Locale } from "@/i18n/index";

export function SiteHeader({
  dict,
  locale,
  className,
}: {
  dict: Pick<Dict["header"], "products" | "trackAnOrder" | "startAnOrder">;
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
          <div className="hidden items-center gap-7 sm:flex">
            <Link
              href="/order"
              className="flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-200 hover:text-foreground"
            >
              {dict.products}
            </Link>
            <Link
              href="/orders/demo"
              className="flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-200 hover:text-foreground"
            >
              {dict.trackAnOrder}
            </Link>
          </div>
          <MobileMenu locale={locale} />
          <AccountLink />
          <span className="hidden sm:flex">
            <ThemeToggle />
          </span>
          <span className="hidden sm:flex">
            <LanguageSwitcher locale={locale} />
          </span>
          <Link
            href="/order"
            className="hidden min-h-11 items-center border border-foreground bg-foreground px-4 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e] sm:flex"
          >
            {dict.startAnOrder}
          </Link>
        </nav>
      </div>
    </header>
  );
}
