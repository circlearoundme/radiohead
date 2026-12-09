# Security audit — December 2026 round

Scope: full sweep of src/, supabase/migrations, next.config, API routes,
server actions, auth/session plumbing, money paths, storage, emails.

## Findings and fixes

### S1 — Critical: `approveProof` had no authorization (fixed)
`approveProof(orderId)` was a public "use server" action that approved a
waiting proof and triggered the payment capture with **no check that the
caller is the buyer or holds the access token**. Anyone who learned an order
UUID (emails, logs, referrers) could approve someone else's proof and cause
their authorized card to be captured.
Fix: the action now requires the signed-in buyer or the per-order access
token (constant-time comparison); the guest tracking page passes its token
through `OrderActions`. Knowing the UUID alone is never enough — same rule
as the tracking page and `startCheckout`.

### S2 — Medium: `/api/admin-check` was unguarded (removed)
The diagnostics endpoint from the admin-RLS debugging saga exposed session
internals (user id, token expiry, profile role) to anyone. Deleted — the
saga is fixed and it no longer has a purpose.

### S3 — Medium: no security headers (fixed)
`next.config.ts` now sets `X-Content-Type-Options: nosniff`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
and a restrictive `Permissions-Policy` on every route. A strict CSP was
deliberately skipped: Next's inline hydration scripts plus framer-motion's
inline styles would force `unsafe-inline` everywhere, which removes most of
the value. Revisit if the site hardens.

### S4 — Low: secret comparisons were timing-unsafe (fixed)
`ADMIN_API_TOKEN` (proof upload, cleanup cron), `CRON_SECRET` (crons) and the
per-order access tokens were compared with `===`. All now go through
`src/lib/secret-compare.ts` (`crypto.timingSafeEqual` over sha256 digests).

## Verified clean (no action needed)

- **All 18 admin server actions** start with `isSignedInAdmin()` (verified
  per-function), including `deleteOrder`, `sendOrderInvoice`, `setUserRole`.
- **`place_order` rpc**: `security definer`, product resolved server-side,
  file ownership validated (`created_by` match for buyers; only unclaimed
  files attachable), EXECUTE revoked from anon/authenticated (0016/0017);
  the app calls it only via the service role with `p_buyer` taken from the
  server's own session — the client cannot inject a price or a buyer.
- **Prices**: quoted server-side (`quoteProduct`); checkout lines built from
  the stored item, not client input; capture amount capped at the authorized
  amount (`capture.ts`).
- **Webhooks**: signature verification on the raw body, idempotent via
  `processed_events` claim-first, 5xx on DB failure, session state retrieved
  fresh from Stripe.
- **Storage**: `guest/` + `uid/` prefix policies; filenames sanitized (no
  `%` in keys); admin upload route guarded, 50 MB cap, PDF/zip only.
- **Tracking pages / payment success / startCheckout**: token-or-buyer rule,
  no-exist and no-access return the same "not found".
- **Open redirects**: login/signup `next` accepts only same-site paths
  (rejects `//`).
- **Admin panel**: guarded in the layout, `robots: noindex`, plus per-action
  guards; the admin RLS recursion saga fixed in 0013.
- **No secrets in the repo** (scan for key patterns); no stray logging of
  sensitive values; rate limiting on `/api/price` with Upstash + in-memory
  fallback.
- **RLS test suite** in `supabase/tests/rls_test.sql` covers the read paths.

## Known, accepted

- `placeOrder` has no per-IP rate limit; abuse creates junk orders and shop
  notification emails to one address. Supabase auth endpoints rate-limit
  themselves. Add a limit if junk traffic appears.
- Live-mode checklist (before real customers): activate Stripe account,
  live webhook endpoint + keys, resend domain verification, real
  NEXT_PUBLIC_SITE_URL.
