import type { Locale } from "./index";

// Every number, price and date the app renders goes through here, so the
// formatting follows the interface language rather than the JavaScript default.
// `Intl.NumberFormat("en-IE")` was hardcoded before, which meant a Lithuanian
// visitor saw "€1,234.50" — Irish grouping and a leading currency symbol —
// instead of "1 234,50 €". `toLocaleDateString()` with no argument was worse: the
// server's locale decided, so the same date could render differently on the
// server and in the browser.
const INTL_LOCALE: Record<Locale, string> = {
  en: "en-IE",
  lt: "lt-LT",
};

// Defaulting to "en" keeps the call sites that have no visitor in front of them
// (admin screens, transactional email) on one explicit locale instead of the
// machine's.
export function formatPrice(
  cents: number,
  locale: Locale = "en",
  currency = "EUR",
): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    style: "currency",
    currency,
  }).format(cents / 100);
}

export function formatNumber(value: number, locale: Locale = "en"): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}

export function formatDate(
  value: string | number | Date,
  locale: Locale = "en",
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "medium",
  }).format(new Date(value));
}

export function formatDateTime(
  value: string | number | Date,
  locale: Locale = "en",
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

// Dictionary strings carry placeholders as `{name}`. Substituting them through
// one function keeps the `{...}` syntax in a single place, and the dictionary
// test asserts that both languages declare the same placeholders — the previous
// hand-written `.replace("{max}", ...)` chains silently left `{max}` on the page
// whenever a key gained a new one, or kept the English wording.
export function interpolate(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  );
}
