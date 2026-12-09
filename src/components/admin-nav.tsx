"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS: [string, string][] = [
  ["/admin", "Orders"],
  ["/admin/capacity", "Capacity"],
  ["/admin/stats", "Statistics"],
  ["/admin/products", "Products"],
  ["/admin/users", "Users"],
  ["/admin/assets", "Samples & templates"],
  ["/admin/settings", "Settings"],
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-border font-label text-xs uppercase tracking-[0.07em]">
      {TABS.map(([href, label]) => {
        const active =
          href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center border-b-2 pb-1 transition-colors ${
              active
                ? "border-accent text-accent-ink"
                : "border-transparent hover:border-accent hover:text-accent-ink"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
