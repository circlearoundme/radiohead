// The per-order access token is a capability: holding it lets a guest read the
// order and approve the proof, which captures the card. It used to travel only
// as `?t=` in the URL, so it reached analytics, browser history and any log that
// keeps a query string.
//
// It now also lives in an `httpOnly` cookie for the browser that placed the
// order. Two places write it: the server action that creates the order, and the
// middleware, which stamps it when a visitor arrives from an email link and then
// redirects to the same URL without the parameter. The middleware is the one that
// matters for links: a page render cannot set a cookie, so without it a visitor
// who refreshed after the address bar was scrubbed had no token anywhere.
//
// The `?t=` form still works, because an email link may be opened on a device
// that has no cookie.
export const ORDER_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function orderCookieName(orderId: string): string {
  return `ot_${orderId.replace(/-/g, "")}`;
}

export function orderCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ORDER_COOKIE_MAX_AGE,
  };
}

export type TokenParamTarget = {
  orderId: string;
  token: string;
  clean: URL;
};

// Where an email link should land. Returns the order the token belongs to and
// the same URL without `t`, or null when this request carries no order token.
// The caller redirects to `clean` and writes `token` into the order cookie, so
// the parameter leaves the address bar exactly once, before any page renders.
export function tokenParamTarget(url: URL): TokenParamTarget | null {
  const token = url.searchParams.get("t");
  if (!token) return null;

  // `/lt/orders/<id>` is the crawler-facing twin of `/orders/<id>` (the locale
  // rewrite below maps one onto the other), so match through the prefix.
  const path = url.pathname.replace(/^\/lt(?=\/|$)/, "");
  let orderId: string | null = null;

  if (path.startsWith("/orders/")) {
    orderId = path.slice("/orders/".length).split("/")[0] || null;
  } else if (path === "/payment/success") {
    // Stripe returns here with `?order=`, never with the order in the path.
    orderId = url.searchParams.get("order");
  }

  // A junk id would otherwise mint a cookie nothing can ever match.
  if (!orderId || !ORDER_ID.test(orderId)) return null;

  const clean = new URL(url.toString());
  clean.searchParams.delete("t");
  return { orderId, token, clean };
}
