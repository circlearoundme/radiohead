"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useDict } from "@/i18n/context";

const KEY = "cookie-consent";

export function CookieConsent() {
  const { dict } = useDict();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) !== "accepted") setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  function accept() {
    try {
      localStorage.setItem(KEY, "accepted");
    } catch {}
    setVisible(false);
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="fixed inset-x-4 bottom-4 z-50 rounded-card border border-border bg-surface p-4 shadow-lg sm:left-auto sm:right-6 sm:max-w-md"
          role="dialog"
          aria-label="Cookie notice"
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            {dict.content.consent.text}{" "}
            <Link href="/legal/privacy" className="text-accent underline">
              {dict.content.consent.link}
            </Link>
          </p>
          <button
            type="button"
            onClick={accept}
            className="mt-3 border border-transparent bg-foreground px-5 py-2 text-sm font-semibold text-background transition-colors duration-300 hover:border-accent hover:bg-accent hover:text-white"
          >
            {dict.content.consent.accept}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
