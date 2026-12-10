"use client";

import { useSyncExternalStore } from "react";
import { Analytics } from "@vercel/analytics/next";
import { consentSnapshot, consentServerSnapshot, subscribeConsent } from "./consent-store";

// Product analytics is not essential, so it waits for a yes. Mounting it
// unconditionally is what made the consent banner decorative: the script loaded
// and reported before the visitor had answered anything.
export function AnalyticsWithConsent() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    consentSnapshot,
    consentServerSnapshot,
  );
  if (consent !== "granted") return null;
  return <Analytics />;
}
