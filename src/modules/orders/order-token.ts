import { cookies } from "next/headers";
import { orderCookieName, orderCookieOptions } from "./order-cookie";

export async function setOrderTokenCookie(orderId: string, token: string): Promise<void> {
  if (!token) return;
  try {
    const store = await cookies();
    store.set(orderCookieName(orderId), token, orderCookieOptions());
  } catch {
    // A Server Component render cannot set cookies; the caller is a Server
    // Action, and the email link still works if this ever fails.
  }
}

export async function readOrderTokenCookie(orderId: string): Promise<string | undefined> {
  try {
    const store = await cookies();
    return store.get(orderCookieName(orderId))?.value;
  } catch {
    return undefined;
  }
}

// One rule for every entry point: a token in the URL wins (an email link opened
// on a device that has no cookie), then the cookie (the browser that placed the
// order, or one the middleware stamped from a link). Both are untrusted until
// `secretMatches` compares them to the order's stored token.
export async function resolveOrderToken(
  orderId: string,
  urlToken?: string,
): Promise<string | undefined> {
  if (urlToken) return urlToken;
  return readOrderTokenCookie(orderId);
}
