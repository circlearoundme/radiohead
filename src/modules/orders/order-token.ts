import { cookies } from "next/headers";

// The per-order access token is a capability: holding it lets a guest read the
// order and approve the proof, which captures the card. It used to travel only
// as `?t=` in the URL, so it reached analytics, browser history and any log that
// keeps a query string.
//
// The token is now also set as an httpOnly cookie for the browser that placed
// the order, so in-app navigation never has to put it in a URL. The `?t=` form
// stays supported for email links, where there is no cookie to lean on, and the
// page strips it from the address bar once it has been read.
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function cookieName(orderId: string): string {
  return `ot_${orderId.replace(/-/g, "")}`;
}

export async function setOrderTokenCookie(orderId: string, token: string): Promise<void> {
  if (!token) return;
  try {
    const store = await cookies();
    store.set(cookieName(orderId), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE_SECONDS,
    });
  } catch {
    // A Server Component render cannot set cookies; the caller is a Server
    // Action, and the email link still works if this ever fails.
  }
}

export async function readOrderTokenCookie(orderId: string): Promise<string | undefined> {
  try {
    const store = await cookies();
    return store.get(cookieName(orderId))?.value;
  } catch {
    return undefined;
  }
}
