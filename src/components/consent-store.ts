"use client";

// One store for the cookie notice, because two components now depend on the
// answer: the banner that asks, and the analytics script that must stay off
// until the visitor has said yes. The banner used to write localStorage and
// nothing read it, so "accept" changed a pixel and no behaviour.
const KEY = "cookie-consent";
const EVENT = "cookie-consent-change";

export type Consent = "granted" | "denied" | "unset";

export function consentSnapshot(): Consent {
  try {
    const value = localStorage.getItem(KEY);
    if (value === "accepted") return "granted";
    if (value === "denied") return "denied";
    return "unset";
  } catch {
    return "unset";
  }
}

// The server cannot see localStorage, so it renders the banner's initial state
// as "unset" and the client corrects it. Analytics is not rendered on the server
// at all, which is why "unset" is the safe server answer.
export function consentServerSnapshot(): Consent {
  return "unset";
}

export function subscribeConsent(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function setConsent(value: "granted" | "denied"): void {
  try {
    localStorage.setItem(KEY, value === "granted" ? "accepted" : "denied");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}
