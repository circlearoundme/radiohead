import Link from "next/link";
import { cn } from "@/lib/utils";

const links = [
  { href: "/order", label: "Products" },
  { href: "/orders/demo", label: "Track an order" },
];

export function SiteHeader({ className }: { className?: string }) {
  return (
    <header className={cn("flex items-center justify-between py-6", className)}>
      <Link href="/" className="font-display text-2xl tracking-tight">
        Print<span className="text-accent">Hub</span>
      </Link>
      <nav className="flex items-center gap-6 text-sm text-muted-foreground">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="transition-colors hover:text-foreground"
          >
            {l.label}
          </Link>
        ))}
        <Link
          href="/order"
          className="rounded-full bg-accent px-4 py-1.5 text-white transition-transform duration-300 hover:scale-105"
        >
          Start an order
        </Link>
      </nav>
    </header>
  );
}
