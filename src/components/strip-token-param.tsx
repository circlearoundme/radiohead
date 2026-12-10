"use client";

import { useEffect } from "react";

// The order pages accept `?t=` for links that arrive from an email, where there
// is no cookie to lean on. Once the page has read it, the token has no business
// staying in the address bar: it survives in history and in everything the URL
// is copied into. `replaceState` removes it without a navigation, so the server
// render that already happened is untouched.
export function StripTokenParam() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("t")) return;
    url.searchParams.delete("t");
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);

  return null;
}
