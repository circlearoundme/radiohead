import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE } from "@/i18n/index";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { locale?: string } | null;
  if (!body || !isLocale(body.locale)) {
    return NextResponse.json({ error: "Invalid locale." }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LOCALE_COOKIE, body.locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return res;
}
