import { en, type Dict } from "./en";
import { lt } from "./lt";

export type Locale = "en" | "lt";

export const LOCALE_COOKIE = "locale";

export const LOCALES: { code: Locale; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "lt", label: "LT" },
];

const dictionaries: Record<Locale, Dict> = { en, lt };

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "en" || value === "lt";
}

export function getDict(locale: Locale): Dict {
  return dictionaries[locale];
}
