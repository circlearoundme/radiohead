# Security operations

The audit history lives in [SECURITY_AUDIT.md](SECURITY_AUDIT.md). This file is
the operator's side: the settings the code cannot enforce, how to roll the CSP
out, how to rotate credentials, and what to do when something looks wrong.

## Supabase project settings (not code)

These are dashboard settings. The app assumes them; verify after creating a
project or cloning to a new one.

- **Auth → Email**: confirmation **on**. `place_order` binds `buyer_id` from
  the session, so an unconfirmed account should not be able to order.
- **Auth → Passwords**: minimum length **12**, require a mix of characters,
  and enable the leaked-password (HIBP) check. The signup form only hints at
  the policy; the server is the authority.
- **Auth → Rate limits**: keep the defaults. The email sender and the token
  endpoint are the two that get abused first.
- **Auth → MFA**: enrol TOTP for every `admin` and `staff` account. Nothing in
  the app can demand it, and an admin session can capture cards and read every
  customer's artwork. This is the single highest-value setting here.
- **Storage**: keep `artwork` private and `assets` public. The `artwork`
  ceiling is pinned to 50 MB by `0022`; do not raise it without raising
  `NEXT_PUBLIC_MAX_FILE_MB`.
- **Database → Backups**: point-in-time recovery on before the first real
  order.
- **RLS**: every table in `public` must have it enabled. `0022` closed
  `profiles` and `organizations`, the last two that did not. Re-run the
  verification queries in the audit doc after adding a table.
- **Prove it, don't assume it**: `supabase/tests/rls_test.sql` is the authority
  on the policies (16 assertions). Run it in the SQL editor, or set the
  `SUPABASE_DB_URL` repository secret — pointing at a disposable or branch
  database, since the script writes and deletes fixture rows — to have CI run
  it. Without that secret the job skips and only prints a notice.

## Secrets

| Secret | Used by | Rotate by |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | every service-role read, `place_order` | Supabase → Settings → API, then redeploy |
| `STRIPE_SECRET_KEY` | checkout, capture, invoice | Stripe → Developers → API keys |
| `STRIPE_WEBHOOK_SECRET` | `/api/webhooks/stripe` | re-create the endpoint secret, update, replay missed events |
| `CRON_SECRET` | both cron routes | Vercel Cron or the scheduler config |
| `ADMIN_API_TOKEN` | cron fallback only (no longer accepted by the proof route) | scheduler config |
| `RESEND_API_KEY` | transactional email | Resend dashboard |
| `SENTRY_AUTH_TOKEN` | source-map upload at build | Sentry → Settings → Auth tokens |

Anything that ever reached a log, a shell history, a screenshot or a CI log is
compromised: rotate it, do not wait for evidence of use. The service-role key
bypasses RLS everywhere, so treat a leak as a full database breach.

`npm run lint` and CI both refuse a commit containing a credential pattern;
that check is a smoke alarm, not a guarantee.

## Content-Security-Policy rollout

The policy is built per request in `src/middleware.ts` and shipped as
`Content-Security-Policy-Report-Only`. To enforce it:

1. Add a report sink (Sentry, or a `report-uri` endpoint) and browse the whole
   flow: landing → configurator → upload → checkout → tracking → admin.
2. Fix or nonce anything reported. Inline scripts need the nonce the middleware
   sets on `x-nonce`; `style-src` keeps `'unsafe-inline'` because framer-motion
   sets inline styles.
3. Set `CSP_ENFORCE=1` and redeploy.
4. Re-verify the Stripe redirect, the PDF.js worker (`worker-src blob:`) and
   Supabase signed URLs (`img-src`/`connect-src` on the project origin) still
   work.

The dev/e2e server runs on plain HTTP, so `upgrade-insecure-requests` is only
emitted in production.

## Headers

Set in `next.config.ts` for every route: `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`,
`Strict-Transport-Security`, `Cross-Origin-Opener-Policy`,
`Cross-Origin-Resource-Policy`. `/admin`, `/account`, `/orders`, `/payment` and
`/api` additionally get `X-Robots-Tag: noindex`.

HSTS is set with `includeSubDomains` and no `preload`: do not add `preload`
until every subdomain is HTTPS-only, since removal takes months.

## Rate limits

`src/lib/rate-limit.ts` uses Upstash when `UPSTASH_REDIS_REST_URL` is set and a
bounded in-memory fallback otherwise. The fallback is per-instance and resets on
deploy — fine for one region, weak under scale-out. Configure Upstash before
launch.

Current limits: `/api/price` 30/min, `/api/orders/files` 30/min per IP and per
user, `/api/files/signed-url` 40/min, `placeOrder` 10/min per connection. The
client key comes from `x-vercel-forwarded-for`, then `x-real-ip`, then the last
`x-forwarded-for` hop — never the client-supplied first entry.

## Audit trail

`admin_audit` (`0023`) records role changes, order status overrides, deletions,
invoicing and settings changes with the acting profile. It is writable only by
the service role, so the admin panel cannot read it — query it from the SQL
editor or Supabase Studio:

```sql
select created_at, action, target, detail
from admin_audit order by created_at desc limit 50;
```

Client-facing state changes are in `order_events`; the two together answer "who
moved this order".

## If something looks wrong

1. **Suspected key leak**: rotate the service-role key first (it is the whole
   database), then Stripe, then `CRON_SECRET`.
2. **Suspected account compromise**: set `profiles.role = 'buyer'` for the
   account, then read `admin_audit` for `profile.role` and `order.*` rows.
3. **Unexpected captures**: check `order_events` for `proof_approved` rows with
   a null `actor` and the `auto-approve` cron window; captures are capped at the
   authorized amount (`modules/orders/capture.ts`), so a wrong capture cannot
   exceed the hold.
4. **Storage abuse**: list the `artwork` bucket by prefix; `guest/` objects older
   than `ORPHAN_UPLOAD_DAYS` are removed by `/api/cron/cleanup`.
5. **Junk orders**: they are visible to staff only, cost nothing until a proof
   is sent, and the cleanup cron never deletes them — delete unpaid ones from
   the admin order page (paid orders must be kept for accounting).
