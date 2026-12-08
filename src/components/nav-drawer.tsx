"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useDict } from "@/i18n/context";
import { AccountLink } from "@/components/account-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { Locale } from "@/i18n/index";

const noopSubscribe = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

// True only after client hydration; portals are client-only.
function useMounted() {
  return useSyncExternalStore(noopSubscribe, getTrue, getFalse);
}

// One navigation drawer for every breakpoint. It slides in from the right
// over a dimmed backdrop; Escape, the backdrop and every navigation close it,
// and focus returns to the toggle button.
//
// The overlay and panel render through a portal to document.body: the header
// uses backdrop-blur, and a backdrop-filter makes its element a containing
// block for fixed-position descendants -- rendered inside the header, the
// drawer was sized to the 68px bar instead of the viewport (crushed and
// unreadable on desktop).
export function NavDrawer({
  locale,
  accountProps,
}: {
  locale: Locale;
  accountProps?: { initialSignedIn?: boolean; initialIsAdmin?: boolean };
}) {
  const { dict } = useDict();
  const [open, setOpen] = useState(false);
  const mounted = useMounted();
  const panelId = "site-nav-drawer";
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
    <>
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

      {mounted &&
        createPortal(
          <>
            <AnimatePresence>
              {open && (
                <motion.button
                  type="button"
                  aria-label="Close menu"
                  className="motion-managed fixed inset-0 z-40 cursor-default bg-foreground/20 backdrop-blur-sm"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setOpen(false)}
                />
              )}
            </AnimatePresence>
            {/* Always mounted, translated off-screen when closed: the
                content is rendered with the page (preloaded -- no mount
                pop on first open), and opening is a pure slide. */}
            <motion.aside
              id={panelId}
              aria-hidden={!open}
              inert={!open}
              className="motion-managed fixed inset-y-0 right-0 z-50 flex w-[min(320px,88vw)] flex-col border-l border-border bg-surface shadow-xl"
              initial={{ x: "100%" }}
              animate={{ x: open ? 0 : "100%" }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              style={{ visibility: open ? "visible" : "hidden" }}
            >
                  <nav className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
                    <Link
                      href="/order"
                      onClick={() => setOpen(false)}
                      className="flex min-h-12 items-center justify-center border border-foreground bg-foreground px-4 text-center text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-[#14120e]"
                    >
                      {dict.header.startAnOrder}
                    </Link>
                    <div className="my-1 h-px bg-border" />
                    {links.map((l) => (
                      <Link
                        key={l.href}
                        href={l.href}
                        onClick={() => setOpen(false)}
                        className="flex min-h-11 items-center px-3 font-display text-sm font-medium tracking-tight text-foreground transition-colors duration-200 hover:bg-accent-soft hover:text-accent-ink"
                      >
                        {l.label}
                      </Link>
                    ))}
                    <div
                      className="mt-2 flex flex-col gap-1 border-t border-border px-3 pt-3"
                      onClick={() => setOpen(false)}
                    >
                      <AccountLink
                        initialSignedIn={accountProps?.initialSignedIn}
                        initialIsAdmin={accountProps?.initialIsAdmin}
                      />
                    </div>
                  </nav>
                  <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
                    <LanguageSwitcher locale={locale} />
                    <ThemeToggle />
                  </div>
                </motion.aside>
          </>,
          document.body,
        )}
    </>
  );
}
