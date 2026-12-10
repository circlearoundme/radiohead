"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDict } from "@/i18n/context";
import type { Dict } from "@/i18n/en";

// The keys point into `dict.admin.nav`, which is also where each page reads its
// own title from. One label per tab in one place: the navigation, the browser tab
// and the page heading can never disagree.
const TABS: { href: string; label: keyof Dict["admin"]["nav"] }[] = [
  { href: "/admin", label: "orders" },
  { href: "/admin/capacity", label: "capacity" },
  { href: "/admin/stats", label: "stats" },
  { href: "/admin/products", label: "products" },
  { href: "/admin/users", label: "users" },
  { href: "/admin/assets", label: "assets" },
  { href: "/admin/settings", label: "settings" },
];

export function AdminNav() {
  const pathname = usePathname();
  const { dict } = useDict();

  return (
    <nav className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-b border-border font-label text-xs uppercase tracking-[0.07em]">
      {TABS.map(({ href, label }) => {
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
            {dict.admin.nav[label]}
          </Link>
        );
      })}
    </nav>
  );
}
