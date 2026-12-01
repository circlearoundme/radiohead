import { cookies, headers } from "next/headers";
import { getDict, isLocale, LOCALE_COOKIE, type Locale } from "./index";
import type { Dict } from "./en";

export async function getLocale(): Promise<Locale> {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(cookieLocale)) return cookieLocale;

  const acceptLanguage = (await headers()).get("accept-language") ?? "";
  const preferred = acceptLanguage
    .split(",")
    .map((part) => part.split(";")[0].trim().toLowerCase());
  if (preferred.some((l) => l.startsWith("lt"))) return "lt";
  return "en";
}

export async function getServerDict(): Promise<{ locale: Locale; dict: Dict }> {
  const locale = await getLocale();
  return { locale, dict: getDict(locale) };
}
