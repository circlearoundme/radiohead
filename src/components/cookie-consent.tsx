"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useDict } from "@/i18n/context";
import {
  consentSnapshot,
  consentServerSnapshot,
  setConsent,
  subscribeConsent,
} from "./consent-store";

export function CookieConsent() {
  const { dict } = useDict();
  const consent = useSyncExternalStore(
    subscribeConsent,
    consentSnapshot,
    consentServerSnapshot,
  );

  return (
    <AnimatePresence>
      {consent === "unset" && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          aria-label={dict.a11y.cookieNotice}
          className="fixed inset-x-4 bottom-4 z-50 rounded-card border border-border bg-surface p-4 shadow-lg sm:left-auto sm:right-6 sm:max-w-md"
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            {dict.content.consent.text}{" "}
            <Link href="/legal/privacy" className="text-accent-ink underline">
              {dict.content.consent.link}
            </Link>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setConsent("granted")}
              className="border border-transparent bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-accent-on"
            >
              {dict.content.consent.accept}
            </button>
            {/* Refusing has to exist, or "accept" is the only answer the site
                records and the notice is not a choice. */}
            <button
              type="button"
              onClick={() => setConsent("denied")}
              className="min-h-11 px-2 text-sm font-semibold text-muted-foreground underline transition-colors duration-300 hover:text-foreground"
            >
              {dict.content.consent.decline}
            </button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
