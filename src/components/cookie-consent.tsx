"use client";

import { useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useDict } from "@/i18n/context";

const KEY = "cookie-consent";
const EVENT = "cookie-consent-change";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot(): boolean {
  try {
    return localStorage.getItem(KEY) === "accepted";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return true;
}

export function CookieConsent() {
  const { dict } = useDict();
  const accepted = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const accept = useCallback(() => {
    try {
      localStorage.setItem(KEY, "accepted");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return (
    <AnimatePresence>
      {!accepted && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="fixed inset-x-4 bottom-4 z-50 rounded-card border border-border bg-surface p-4 shadow-lg sm:left-auto sm:right-6 sm:max-w-md"
          role="dialog"
          aria-label={dict.a11y.cookieNotice}
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            {dict.content.consent.text}{" "}
            <Link href="/legal/privacy" className="text-accent-ink underline">
              {dict.content.consent.link}
            </Link>
          </p>
          <button
            type="button"
            onClick={accept}
            className="mt-3 border border-transparent bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on"
          >
            {dict.content.consent.accept}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
