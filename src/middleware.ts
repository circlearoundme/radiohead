import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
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
    return NextResponse.rewrite(rewritten, { request: { headers } });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.next();
  }

  const { supabase, response } = getSupabaseRouteClient(request);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (request.nextUrl.pathname.startsWith("/account") && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    // getUser() may have refreshed the session cookies onto `response` -- a
    // bare redirect would drop them and log the user out. Carry them over.
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)",
  ],
};
