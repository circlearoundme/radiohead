import Link from "next/link";
import { cn } from "@/lib/utils";
import { AccountLink } from "@/components/account-link";
import { ThemeToggle } from "@/components/theme-toggle";

const links = [
  { href: "/order", label: "Products" },
  { href: "/orders/demo", label: "Track an order" },
];

export function SiteHeader({ className }: { className?: string }) {
  return (
    <header
      className={cn(
        "sticky top-0 z-50 -mx-5 border-b border-border bg-background/80 px-5 backdrop-blur-xl",
        className,
      )}
    >
      <div className="flex h-[68px] items-center justify-between">
        <Link
          href="/"
          className="flex min-h-11 items-center font-display text-lg font-bold tracking-tight"
        >
          Print<span className="text-accent">Hub</span>
        </Link>
        <nav className="flex items-center gap-7">
          <div className="hidden items-center gap-7 sm:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-200 hover:text-foreground"
              >
                {l.label}
              </Link>
            ))}
          </div>
          <AccountLink />
          <ThemeToggle />
          <Link
            href="/order"
            className="flex min-h-11 items-center border border-foreground bg-foreground px-4 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-white"
          >
            Start an order
          </Link>
        </nav>
      </div>
    </header>
  );
}
