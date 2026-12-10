import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { orderCookieName, orderCookieOptions, tokenParamTarget } from "@/modules/orders/order-cookie";

// A strict policy is still new here, so it ships as Report-Only and only
// blocks when CSP_ENFORCE=1 is set after the reports come back clean.
const CSP_ENFORCE = process.env.CSP_ENFORCE === "1";
const CSP_HEADER = CSP_ENFORCE
  ? "Content-Security-Policy"
  : "Content-Security-Policy-Report-Only";

function nonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

function supabaseOrigin(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return "";
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

function buildCsp(value: string): string {
  const supabase = supabaseOrigin();
  const ws = supabase ? supabase.replace(/^https:/, "wss:") : "";
  const connect = ["'self'", supabase, ws, "https://*.sentry.io"]
    .filter(Boolean)
    .join(" ");
  const img = ["'self'", "data:", "blob:", supabase].filter(Boolean).join(" ");

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${value}' 'strict-dynamic' https://js.stripe.com`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${img}`,
    "font-src 'self' data:",
    `connect-src ${connect}`,
    "worker-src 'self' blob:",
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
  ];
  if (process.env.NODE_ENV === "production") {
    directives.push("upgrade-insecure-requests");
  }
  return directives.join("; ");
}

export async function middleware(request: NextRequest) {
  const value = nonce();
  const csp = buildCsp(value);
  // Only the nonce travels on the request: `src/lib/nonce.ts` reads it to stamp
  // the inline scripts. The policy itself is a response header, and the copy this
  // used to put on the request was never read by anything.
  request.headers.set("x-nonce", value);

  const finish = <T extends NextResponse>(response: T): T => {
    response.headers.set(CSP_HEADER, csp);
    return response;
  };

  // An email link carries the guest's order token in `?t=`, and that token
  // approves the proof, which captures the card. Stamp it into the httpOnly
  // order cookie and redirect to the same URL without it: a page render cannot
  // set a cookie, and the page's scrubber only edits the address bar, so a
  // visitor who refreshed after it ran was left with neither URL nor cookie.
  // Doing it here also means the token never reaches analytics or a log that
  // keeps a query string.
  const tokenTarget = tokenParamTarget(request.nextUrl);
  if (tokenTarget) {
    const redirect = NextResponse.redirect(tokenTarget.clean, 307);
    redirect.cookies.set(
      orderCookieName(tokenTarget.orderId),
      tokenTarget.token,
      orderCookieOptions(),
    );
    return finish(redirect);
  }

  // Crawlable Lithuanian routes: /lt/<path> renders the same page with the
  // locale cookie set for this request. English stays on bare paths, so
  // crawlers see two stable URLs and the site can declare hreflang.
  if (request.nextUrl.pathname === "/lt" || request.nextUrl.pathname.startsWith("/lt/")) {
    const headers = new Headers(request.headers);
    const existing = request.headers.get("cookie");
    const cookie = existing?.includes("locale=lt")
      ? existing
      : `${existing ? `${existing}; ` : ""}locale=lt`;
    headers.set("cookie", cookie);
    const rewritten = request.nextUrl.clone();
    rewritten.pathname = request.nextUrl.pathname.replace(/^\/lt/, "") || "/";
    return finish(NextResponse.rewrite(rewritten, { request: { headers } }));
  }

  if (!isSupabaseConfigured()) {
    return finish(NextResponse.next({ request: { headers: request.headers } }));
  }

  // A Supabase auth outage used to throw here, and this middleware runs on every
  // page: an unreachable auth server took the shop down with it, including pages
  // that need no session at all. Read it as "signed out" instead -- the worst
  // case is a visitor asked to sign in again, and /account still fails closed.
  let user: { id: string } | null = null;
  let response: NextResponse | null = null;
  try {
    const client = getSupabaseRouteClient(request);
    response = client.response;
    // getSession() reads the cookie and checks the JWT locally; getUser() asks
    // the auth server. This middleware runs on every page and the only question
    // it answers is "is there a session to redirect from /account for?" -- the
    // pages and route handlers verify the token themselves (and refresh it), so
    // the network round-trip here was pure latency. An expired-but-refreshable
    // session still counts as a session, which is what we want: the page below
    // is the one that decides, and it can refresh.
    const {
      data: { session },
    } = await client.supabase.auth.getSession();
    user = session?.user ? { id: session.user.id } : null;
  } catch (error) {
    console.error("middleware auth lookup failed", error);
    return finish(NextResponse.next({ request: { headers: request.headers } }));
  }

  if (request.nextUrl.pathname.startsWith("/account") && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    // Reading the session may have refreshed the cookies onto `response`, and a
    // bare redirect would drop them, logging the user out on the next request.
    // Carry them over.
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return finish(redirect);
  }

  return finish(response ?? NextResponse.next({ request: { headers: request.headers } }));
}

export const config = {
  // /api/webhooks and /api/cron are machine endpoints: they carry no session
  // cookie, so the auth lookup below is pure latency on them, and a Supabase
  // auth outage would turn into a webhook outage. They authenticate their
  // caller themselves (Stripe signature, shared secret).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)",
  ],
};
