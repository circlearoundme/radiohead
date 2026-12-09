# Security audit — second round, December 2026

Scope: every route handler, server action, page that reads with the service
role, all 23 migrations and storage policies, middleware, headers, rate
limiting, Sentry wiring and CI. Static audit plus the checks listed under
"Verification"; no live project was available to this round.

The first round's findings and fixes are preserved at the bottom of this file.

## Critical

### C1 — `profiles` had no RLS at all (fixed)
`0001_initial_schema.sql` enables RLS on orders, order_items, order_files,
order_events, payments and org_members — but not on `profiles`. No later
migration added it. Supabase grants anon/authenticated full table privileges by
default, so the anon key that ships in every browser bundle could read every
row (`id`, `full_name`, `role`), and because `0016` only revoked `UPDATE`,
could `DELETE` its own row and `INSERT` it back with `role = 'admin'`. Since
`isSignedInAdmin()` is nothing but a read of that table, that was total
takeover: admin panel, every order, buyer emails, customer artwork, Stripe
capture, invoicing. The policy added by `0013` was inert for the same reason.

Fix (`0022`): `alter table profiles enable row level security` with a
`id = auth.uid()` read policy, plus `revoke insert, update, delete, truncate`
from anon/authenticated. `SELECT` stays granted on purpose — the orders and
order_files policies read `profiles` in a subquery, and those expressions are
evaluated with the caller's privileges, so revoking `SELECT` would turn "no
rows" into `permission denied for table profiles`.

### C2 — `organizations` had no RLS and no policy (fixed)
Billing address, VAT id and payment terms were readable and writable by anyone
holding the anon key. The app does not create organizations yet, so no live
data was exposed by it. Fix (`0022`): RLS enabled with no policies, and all
privileges revoked from anon/authenticated. The service role still bypasses
RLS for a future B2B UI.

## High

### H1 — IDOR write on `/api/orders/files` (fixed)
The route took an `orderId` from the request body and wrote it into
`order_files` with the service role, checking only that the storage-key prefix
matched the caller. Knowing any order UUID was enough to attach your own
artwork row to someone else's order — it then appeared as their print file in
`/account/orders/[id]` and in the admin job sheet, and it squatted the file id
so the real placement could not claim it.
Fix: `orderId` is gone from the request. The row is always created unclaimed
(`order_id: null`) and `place_order` (`0017`) claims files by id with the
ownership check that already existed. The route now also enforces the
extension allow-list, the size ceiling, the filename/key agreement and a
`30/min` limit per IP and per user, none of which it had (the docs claimed a
rate limit that did not exist).

### H2 — Any signed-in user could read the whole `order-files` bucket (fixed)
`0003` created the policy `"authenticated users can read order files"`;
`0012` dropped `"authenticated users can read order-files"` (hyphen). `drop
policy if exists` is silent, so the original policy survived and granted
`authenticated` read on every object in that bucket. The bucket is unused,
which is the only reason this was not an incident.
Fix (`0022`): the policy is dropped by its real name. The bucket is now
inaccessible and can be deleted once verified empty.

### H3 — One static secret could mutate orders and capture money (fixed)
`/api/admin/orders/[id]/proof` accepted `x-admin-token: $ADMIN_API_TOKEN` as an
alternative to a session, so one shared, long-lived value could upload proofs
and email buyers for any order, with `actor` recorded as `null` in
`order_events`. The same secret authorizes `/api/cron/auto-approve`, which
captures authorized payments.
Fix: the proof route is session-only (`isSignedInAdmin(true)`), and every
`order_events` row it writes now carries the acting admin id. The machine
credential is confined to the two cron routes, where a machine is the only
possible caller; both now compare in constant time (`auto-approve` used `===`,
contradicting the first round's claim). `CRON_SECRET` is the documented
credential for schedulers, and `ADMIN_API_TOKEN` remains as a fallback for
deployments that already wired it.

### H4 — Unbounded anonymous upload path (fixed)
The `artwork` bucket limit was 500 MB (`0005`) while the app advertises 50 MB,
and the 50 MB check is client-side only. Anonymous uploads are required for
guest checkout, so the ceiling itself is the control.
Fix (`0022`): the bucket limit is 50 MB, matching `NEXT_PUBLIC_MAX_FILE_MB`, and
`/api/orders/files` refuses metadata above that.

### H5 — Rate limits were keyed on attacker-controlled input (fixed)
`clientKeyFromRequest` used the left-most `x-forwarded-for` entry, which the
client supplies, so a forged header meant a fresh bucket per request. The
in-memory fallback also retained every key forever.
Fix: `x-vercel-forwarded-for`, then `x-real-ip`, then the last hop (the one our
proxy appended); the fallback sweeps expired buckets past 10k keys. Limits
added to `/api/files/signed-url` (`40/min`) and `placeOrder` (`10/min` per
connection, which also bounds the outbound VIES lookups and shop emails it
triggers).

## Medium

### M1 — `/api/status` disclosed live infrastructure (fixed)
An unauthenticated GET reported which integrations were configured (service
role present, Stripe, webhook secret, mailer, Redis, Sentry). Useful recon and
a deployment-state oracle. Fix: admin session required; `docs/DEPLOYMENT.md`
now says to sign in first.

### M2 — `/api/uploads` handed out the session access token (fixed)
The endpoint existed only to tell the browser its storage prefix and its
access token, and it returned the token in JSON to any caller. Deleted: the
browser client already holds its own session, so `uploadTarget()` in
`modules/files/tus-upload.ts` reads the prefix and token locally.

### M3 — No CSP, no HSTS, no COOP/CORP (fixed)
`next.config.ts` now sets `Strict-Transport-Security`,
`Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` and
`X-Robots-Tag: noindex` on `/admin`, `/account`, `/orders`, `/payment`, `/api`.
The CSP is built per request in `src/middleware.ts` with a nonce that the root
layout puts on its two inline scripts. It ships as
`Content-Security-Policy-Report-Only` and becomes enforcing with
`CSP_ENFORCE=1` once the reports are clean — the first round's reason for
skipping CSP entirely (inline hydration scripts) is now handled by the nonce.
`style-src` still needs `'unsafe-inline'` for framer-motion's inline styles.

### M4 — Signed-URL minting was a capability oracle (tightened)
`/api/files/signed-url` minted a 5-minute URL for any `order_files` row with
`created_by is null and order_id is null` to *any* signed-in caller, and for
guest rows to anyone holding the key. Now: a registered upload is previewable
only by its registrant, a claimed file only by that order's buyer or staff,
and the anonymous `guest/` capability (needed before checkout, when there is no
account) stays. TTL is 60 s, the response is `no-store`, and the route is
rate-limited. The capability model is documented in `docs/ARCHITECTURE.md`.

### M5 — No abuse defence on guest checkout (fixed)
Every guest order triggers an outbound VIES lookup and a shop notification
email. `placeOrder` is now rate-limited per connection. Bot protection
(Turnstile/hCaptcha) is still the stronger control and is listed as an open
item below.

### M6 — Admin surface guarded once, by a layout (fixed)
Layouts and pages render in parallel, so the guard in `admin/layout.tsx` alone
is thin for pages that then read with the service role. Every admin page now
calls `requireAdmin()` itself. The unverified `getSession()` fallback in
`modules/auth/admin.ts` is unchanged (it is what keeps the panel usable when an
access token has just expired) but its safety argument is restated: PostgREST
verifies the JWT and `0022` scopes the profile read to `auth.uid()`. Role
changes and destructive actions now write to `admin_audit` (`0023`).

### M7 — Sentry received cookies and capability tokens (fixed)
`captureRequestError` forwards request headers and the URL, and order pages
carry `?t=<access_token>`. `sentry-common.ts` now strips `cookie`,
`authorization` and `x-admin-token` headers and redacts `t=` from the URL and
query string; `sendDefaultPii` is explicitly false in all three configs.

## Low

- **L1** Raw PostgREST/Stripe messages reached clients (`place_order`,
  `createCheckoutSession`): now generic, with `console.error` for the detail.
  `details: parsed.error.flatten()` removed from `/api/price`,
  `/api/orders/files` and the proof route.
- **L2** `auto-approve` compared secrets with `===`: fixed (constant time).
- **L3** No explicit Origin/Host check on route handlers. Accepted: JSON bodies
  cannot be sent cross-origin without a preflight, Next.js checks Origin for
  server actions, and Supabase session cookies are `SameSite=Lax`.
- **L4** Docs claimed controls that did not exist (a rate limit on
  `/api/orders/files`, constant-time compares in both crons). Both are now
  true; `docs/ARCHITECTURE.md` and `docs/DEPLOYMENT.md` are updated.
- **L5** CI had no dependency or secret gate, no `permissions:` block, and its
  RLS job gated on `secrets` in a job-level `if`, which cannot read secrets (the
  job therefore never ran). Fixed: `permissions: contents: read`,
  `npm audit --omit=dev --audit-level=high`, a credential-pattern scan, and the
  RLS job gates on job-level `env` instead.
- **L6** Supabase cookie options are not set explicitly; the library defaults
  (`secure`, `SameSite=Lax`, no `domain`) are what we want. Verify after any
  `@supabase/ssr` upgrade.
- **L7** `.env.example` was rewritten: the dead `S3_*` block is gone (Supabase
  Storage is the S3-compatible layer), and `CRON_SECRET`,
  `SHOP_NOTIFICATION_EMAIL`, the retention vars and `CSP_ENFORCE` are listed.
- **L8** The public `assets` bucket trusted the browser's content type; the
  type is now derived from the extension (pdf/zip only), so an HTML or SVG
  payload cannot be stored as `application/pdf`.
- **L9** Role changes and deletions had no audit trail: `admin_audit` (`0023`).
- **L10** Password field advertised `minLength={8}`; now 12. The real policy
  lives in Supabase (see `docs/SECURITY.md`).

## Verified clean

- **`place_order`**: `security definer`, EXECUTE revoked from
  anon/authenticated/public and granted to `service_role` only (`0016`,
  `0017`); product resolved server-side; file ownership validated. The client
  cannot inject a price or a buyer.
- **Prices**: quoted server-side, checkout lines built from the stored item,
  capture capped at the authorized amount (`orders/capture.ts`).
- **Webhooks**: signature verified on the raw body, idempotent through
  `processed_events` claim-first, 5xx on database failure so Stripe retries,
  state re-read from Stripe rather than trusted from the event payload.
- **Proof approval**: buyer-or-token authorization (round one, S1).
- **Open redirects**: login/signup `next` accepts same-site paths only.
- **XSS**: no `dangerouslySetInnerHTML` with user data (only the theme script
  and JSON-LD, both now nonce-gated); React escapes all rendered buyer text.
- **SQL injection**: PostgREST and RPC only, no string-built SQL; the VIES URL
  path is constrained by a strict VAT-ID pattern, so it cannot be traversed.
- **Secrets**: no credentials in the tree or in git history
  (`git log --diff-filter=A`), and `.env*` is ignored.
- **Storage ownership**: `uid/` and `guest/` prefix policies (`0012`), service
  role for staff reads, signed URLs minted after an ownership check.
- **Admin server actions**: all 20 start with an authorization check; only
  `admin` may change roles, and nobody may change their own.

## Open items (accepted, with an owner-less trigger)

- Bot protection on `placeOrder` and signup: rate limits bound the damage, a
  CAPTCHA is the real control. Revisit if junk orders appear.
- Admin MFA (TOTP) and a Supabase password policy of 12+ with HIBP checks are
  project settings, not code — recorded in `docs/SECURITY.md`.
- Guest uploads remain possible under `guest/` (guest checkout needs them).
  Bounded by the 50 MB bucket limit, the per-IP limit on registration and the
  cleanup cron. A server-side upload proxy is the next step if abuse appears.
- `artwork` objects are never deleted for canceled orders (only the cleanup
  cron's retention window).
- The `order-files` bucket should be deleted manually once confirmed empty.

## Verification

```sql
-- C1/C2: expect true/true, then 0 rows for an anon REST call.
select relname, relrowsecurity from pg_class
  where relname in ('profiles', 'organizations');
select has_table_privilege('anon', 'public.profiles', 'insert');   -- false
select has_table_privilege('anon', 'public.organizations', 'select'); -- false

-- H2: expect 0.
select count(*) from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and policyname = 'authenticated users can read order files';

-- H4: expect 52428800.
select file_size_limit from storage.buckets where id = 'artwork';
```

```bash
# H1: `orderId` is ignored now -- the row comes back unclaimed (order_id is
# never taken from the request), so no foreign order can be written to.
curl -s -X POST "$SITE/api/orders/files" -H 'content-type: application/json' \
  -d '{"storageKey":"guest/x/y.pdf","filename":"y.pdf","sizeBytes":10,"contentType":"application/pdf","orderId":"<any-order-uuid>"}'

# M1: must be 401 without an admin session.
curl -s -o /dev/null -w '%{http_code}\n' "$SITE/api/status"

# H3: must be 401 without a session.
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$SITE/api/admin/orders/<id>/proof" \
  -H "x-admin-token: $ADMIN_API_TOKEN" -H 'content-type: application/json' -d '{}'

# M2: expect 404 (route removed).
curl -s -o /dev/null -w '%{http_code}\n' "$SITE/api/uploads"

# M3: expect the report-only header, and noindex on private paths.
curl -sI "$SITE/" | grep -i 'content-security-policy'
curl -sI "$SITE/account" | grep -i 'x-robots-tag'
```

`supabase/tests/rls_test.sql` covers the database side: 16 assertions,
including the new profile/organization/storage-policy checks.

---

# Security audit — first round, December 2026

Findings and fixes from the first sweep, kept for the record. Two of its
claims were wrong and are corrected above: the `order-files` storage policy
was never actually dropped (S3's successor, H2), and the constant-time secret
comparison never reached the auto-approve cron (L2).

### S1 — Critical: `approveProof` had no authorization (fixed)
`approveProof(orderId)` was a public "use server" action that approved a
waiting proof and triggered the payment capture with no check that the caller
is the buyer or holds the access token. Anyone who learned an order UUID could
approve someone else's proof and cause their authorized card to be captured.
Fix: the action requires the signed-in buyer or the per-order access token
(constant-time comparison); the guest tracking page passes its token through
`OrderActions`.

### S2 — Medium: `/api/admin-check` was unguarded (removed)
The diagnostics endpoint exposed session internals (user id, token expiry,
profile role) to anyone. Deleted.

### S3 — Medium: no security headers (superseded by M3)
`next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`,
`Referrer-Policy` and a restrictive `Permissions-Policy`.

### S4 — Low: secret comparisons were timing-unsafe (partly fixed)
`ADMIN_API_TOKEN`, `CRON_SECRET` and the per-order access tokens go through
`src/lib/secret-compare.ts`. The auto-approve cron was missed and is fixed in
this round (L2).
