import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE } from "@/i18n/index";
import { enforceRateLimit } from "@/lib/rate-limit";

// The one state-changing endpoint that needs no session, so it is the one a
// page on another site can drive: a cross-site form post would silently switch
// a visitor's language. `Origin` is the check the browser enforces; requests
// without it (curl, server-to-server) are allowed through, since only a browser
// attaches it in the first place.
export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(
    req,
    "locale",
    20,
    "Too many requests. Try again shortly.",
  );
  if (limited) return limited;

  const origin = req.headers.get("origin");
  if (origin) {
    let sameOrigin = false;
    try {
      sameOrigin = new URL(origin).host === req.headers.get("host");
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) {
      return NextResponse.json(
        { error: "Cross-origin request refused." },
        { status: 403 },
      );
    }
  }

  const body = (await req.json().catch(() => null)) as { locale?: string } | null;
  if (!body || !isLocale(body.locale)) {
    return NextResponse.json({ error: "Invalid locale." }, { status: 400 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LOCALE_COOKIE, body.locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
