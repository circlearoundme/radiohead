"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useDict } from "@/i18n/context";
import { AccountLink } from "@/components/account-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Locale } from "@/i18n/index";

export function MobileMenu({ locale }: { locale: Locale }) {
  const { dict } = useDict();
  const [open, setOpen] = useState(false);
  const panelId = "mobile-nav-panel";
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const links = [
    { href: "/order", label: dict.header.products },
    { href: "/orders/demo", label: dict.header.trackAnOrder },
  ];

  return (
    <div className="sm:hidden">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={dict.header.menu}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 flex-col items-center justify-center gap-[5px] border border-border transition-colors duration-300 hover:border-foreground"
      >
        <span
          className={`h-[2px] w-5 bg-foreground transition-transform duration-300 ${open ? "translate-y-[7px] rotate-45" : ""}`}
        />
        <span
          className={`h-[2px] w-5 bg-foreground transition-opacity duration-200 ${open ? "opacity-0" : "opacity-100"}`}
        />
        <span
          className={`h-[2px] w-5 bg-foreground transition-transform duration-300 ${open ? "-translate-y-[7px] -rotate-45" : ""}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label="Close menu"
              className="fixed inset-0 z-40 cursor-default bg-foreground/20 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              id={panelId}
              className="absolute inset-x-5 top-full z-50 border border-border bg-surface shadow-lg"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              <nav className="flex flex-col p-2">
                <Link
                  href="/order"
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 items-center justify-center border border-foreground bg-foreground px-4 text-center text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e]"
                >
                  {dict.header.startAnOrder}
                </Link>
                <div className="my-2 h-px bg-border" />
                {links.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center px-3 text-sm font-medium transition-colors duration-200 hover:bg-accent-soft"
                  >
                    {l.label}
                  </Link>
                ))}
                <div
                  className="flex flex-col gap-1 border-t border-border px-3 pt-2"
                  onClick={() => setOpen(false)}
                >
                  <AccountLink />
                </div>
                <div className="mt-1 flex items-center justify-between gap-4 border-t border-border px-3 py-3">
                  <LanguageSwitcher locale={locale} />
                  <ThemeToggle />
                </div>
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
