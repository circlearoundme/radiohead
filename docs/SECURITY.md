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
- **Clients read, the service role writes**: `0025` revoked
  `INSERT/UPDATE/DELETE/TRUNCATE` on every `public` table from `anon` and
  `authenticated`, and made that the default for new tables. Nothing in the
  browser writes — every write is a server action with the service-role key —
  so a feature that genuinely needs a client write has to grant it explicitly,
  which is the point: a privilege nothing uses is how the next policy becomes an
  accident. The RLS suite asserts the invariant (`clients hold no write
  privileges`) and that the catalog is still readable without a session.
- **Prove it, don't assume it**: `supabase/tests/rls_test.sql` is the authority
  on the policies (25 assertions), and it fails the run when one is wrong. Run
  it by hand or set the `SUPABASE_DB_URL` repository secret so CI runs it —
  pointing at a disposable or branch database, since the script writes and
  deletes fixture rows. Without that secret the job skips and only prints a
  notice. See [Running the RLS suite](#running-the-rls-suite) for the exact
  connection string.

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

## Running the RLS suite

`supabase/tests/rls_test.sql` is the only thing that proves the row-level
security policies still do what the audit says they do. It is one file: a
PL/pgSQL function holding 25 assertions plus a runner that creates two throwaway
users, calls the function, prints the table and **raises if any row is not
`true`**, so a wrong policy fails the CI job instead of printing a list nobody
reads. The function is deliberately *not* `security definer`: Postgres refuses
`set_config('role', …)` inside one, and switching to `anon`/`authenticated` is
the whole test. The fixtures (two users, their profiles via the signup trigger, an
order each, a few `order_files` rows) are deleted again at the end, so the file
is safe to re-run.

CI runs it in the `rls` job on every push and pull request; the secret is
configured, so the skip notice is dead code kept for a fork or a fresh clone. A
green run means 25 rows and `RLS: all 25 assertions passed`. To run it yourself:

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
```

### What goes in `SUPABASE_DB_URL`

The full Postgres connection string, **session pooler**, with the database
password in it:

```
postgresql://postgres.<project-ref>:<DB-PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
```

All three variants of that line are on **Dashboard → Connect** (choose
"Session pooler"); copy it and substitute the password, which is on
**Dashboard → Project Settings → Database** ("Database password" — reset it
there if it was never saved, and reset it any time it has been pasted into a
chat, an issue or a shell history).

The pieces, in the order they bite:

- **Role must be `postgres`.** The suite switches role itself (`set_config
  ('role', 'authenticated', …)`) and writes two throwaway rows into `auth.users`,
  so it needs a role that can do both — an `anon` or read-only role fails on the
  first statement. With the session pooler the username is
  `postgres.<project-ref>`; Supavisor maps that to `postgres` for you.
- **Use the session pooler, not the direct host.** `db.<project-ref>
  .supabase.co:5432` is IPv6-only on projects created since 2024 and GitHub's
  runners have no IPv6 route. The job does not hang; psql resolves the host to
  `2a05:…` and dies at once with

  ```
  psql: error: connection to server at "db.<ref>.supabase.co" (2a05:d014:…),
  port 5432 failed: Network is unreachable
  ```

  The session pooler is the IPv4 door to the same database.
- **Port `5432`, never `6543`.** `6543` is the *transaction* pooler: it hands
  each statement to a possibly different backend, which breaks `SET ROLE`, the
  `set_config` claims and the runner's temporary table. Expect
  `permission denied` or "temp table does not exist" if you use it.
- **URL-encode the password.** `@`, `#`, `/`, `?`, `&` and `:` all mean
  something in a URL: `p@ss#1` becomes `p%40ss%231`. A long alphanumeric
  password avoids the problem entirely. The CI step passes the value straight to
  `psql` as `"$SUPABASE_DB_URL"`, so shell quoting is handled; the URL encoding
  is not.
- **`?sslmode=require` is optional but recommended.** psql defaults to
  `prefer`, which still negotiates TLS with the pooler — a working CI run without
  the parameter proves nothing is being sent in the clear — but stating it keeps
  a future `PGSSLMODE` change from silently downgrading the connection.
- **Point it at a disposable or branch database.** The suite writes rows in
  `public` and `auth` and then deletes them. On production that is a small but
  real write, and an interrupted run leaves the two `rls-suite-*@example.test`
  users behind.

Set it with:

```bash
gh secret set SUPABASE_DB_URL --repo circlearoundme/radiohead
```

(paste the string at the prompt), or **Settings → Secrets and variables →
Actions → New repository secret**. Then re-run the `rls` job: the skip notice is
replaced by 25 rows and, at the end of the log, `RLS: all 25 assertions passed`.

A wrong policy shows up as an exception naming the failures, for example
`RLS: 2 assertion(s) failed: anon cannot read orders; buyer cannot read proof
rows` — that message is the whole point of the runner.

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
user, `/api/files/signed-url` 40/min, `placeOrder` 10/min per connection,
`/api/locale` 20/min. The
client key is the address a proxy appended:

| Header | Read when | Why |
| --- | --- | --- |
| `x-vercel-forwarded-for` | `VERCEL=1` | the platform overwrites it on every request; anywhere else the client sets it and one forged value per request would be a fresh bucket |
| `x-real-ip` | `VERCEL=1` | same |
| last hop of `x-forwarded-for` | always | the entry our own proxy appended; everything left of it is the caller's |

The first two used to be read unconditionally, which is the same defect the second
audit fixed in H5 in the other direction. The code cannot tell where it runs, so it
asks: off the platform it uses the right-most forwarded hop only.

## Order capability tokens

A guest order is reachable through a token, not through its UUID: the UUID is in
emails, logs and referrers. Since the fifth audit round that token is delivered
as an `httpOnly`, `sameSite=lax` cookie (`ot_<orderId>`, 30 days, path `/`), and
it is read through one helper (`resolveOrderToken`) that prefers a `?t=` in the
URL and falls back to the cookie.

The `?t=` form still exists, because an email link may be opened on a device that
has none. What it must not do is stay in a URL that a referrer or an analytics
script can copy, so the app never puts it there itself -- `placeOrder` redirects
without it and neither Stripe return URL carries it -- and when a visitor arrives
from a link, the middleware copies `t` into the cookie and redirects to the same
URL without it. That is the only place the token can be persisted on the way in:
a page render cannot set a cookie, so a visitor who refreshed after the in-page
scrubber (`components/strip-token-param.tsx`) ran used to be left with neither
URL token nor cookie and saw "order not found" for their own order.

The token is only ever trusted after `secretMatches` compares it to the stored
`orders.access_token`; a wrong or missing one reads as a missing order. It is
still serialised to the client in `OrderActions`' props, so it appears in the
page source of the order page a guest is already authorised to read -- the gain
is that it no longer appears in URLs, history, referrers or query-string logs.
If you add a link that carries it, add it to the scrubber in
`sentry-common.ts` as well.

## Cron schedule

`vercel.json` drives two, both daily and both guarded by
`authorizedMachineRequest`:

| Route | When | What it does |
| --- | --- | --- |
| `/api/cron/auto-approve` | daily 03:00 | captures proofs nobody answered within `AUTO_APPROVE_DAYS`, then runs the capture repair |
| `/api/cron/cleanup` | daily 03:30 | deletes artwork past its retention window and uploads that never became an order |

The repair pass (`modules/orders/reconcile.ts`) exists because `approveAndCapture`
sets the order status before it asks Stripe for money: a failure between the two
left an approved order with an expiring authorization and nothing looking at it
again. It shares the 03:00 invocation because the deployment plan allows two
crons a day and rejects a third or an hourly schedule at deploy time -- a
deployment requirement, not a preference. Moving it to its own route means
running the project on a plan that permits it.

`/api/health` is the unauthenticated liveness probe for an uptime monitor. It
answers `{ ok: true }` and reads nothing, so it stays green during a database
outage. `/api/status` is the operator's view and needs an admin session.

## Consent

`components/consent-store.ts` holds the answer to the cookie notice and
`AnalyticsWithConsent` is the only mount point for `@vercel/analytics`, so
analytics stays off until the visitor says yes and stays off when they say no.
Sentry starts regardless: it is the mechanism that would report a breach, and it
is configured with no cookies, headers, bodies, query strings or user identity.

## Injection sinks

Every `dangerouslySetInnerHTML` on the site is either a fixed string (the theme
script) or JSON-LD built by `jsonLd()` from `src/lib/json-ld.ts`. The helper
escapes `<`, `>`, `&`, U+2028 and U+2029, because `JSON.stringify` does not:
a product description containing `</script>` would otherwise close the
structured-data tag and the rest of it would be parsed as markup. The values
come from the database (product names, taglines, descriptions), so the sink is
admin-reachable rather than public — still a sink, and the only way rows get into
that table is not guaranteed to be the admin panel.

`/api/locale` is the one state-changing endpoint with no session: the language
cookie. It refuses an `Origin` that does not match the request host, so another
site cannot flip a visitor's language, and it is rate limited like the rest.

## Second pass: money and file state (December 2026)

Five findings that the first audit missed, all about *state that is written but
not verified*.

| Finding | What went wrong | Now |
| --- | --- | --- |
| Webhook writes | Every PostgREST write in `webhooks/stripe` was awaited and its `{ error }` discarded. The handler answered `{ received: true }`, the event stayed claimed in `processed_events`, and Stripe never retried: an authorized card could leave the order in `awaiting_payment` forever | Every write goes through `createWriteTracker()` (`src/lib/db-write.ts`). Any failure releases the claim and answers 503, so Stripe retries, and the label of the failed write is in the log |
| `place_order` artwork claim | The ownership check and the `update` were separate statements with no lock. Two concurrent placements of the same file id both passed, the second `update` matched nothing, and the order shipped without artwork | `0028` locks the rows with `select … for update` before inspecting them and asserts the update's row count; a lost file raises instead of returning an order id |
| `order_files.storage_key` | No uniqueness, and registration only requires a `guest/` prefix: a leaked key could be registered again, leaving two rows for one object | `0028` deduplicates and adds a unique index; the registration route treats a repeat from the same uploader as the same upload and anyone else's as a conflict (409) |
| Proof upload | Any regex-shaped key was accepted, so a proof row could point at a missing object or another order's artwork | The route asks storage whether the object exists in `artwork` first (400 if not), and maps a duplicate key to 409 |
| Partial refund | `charge.refunded` wrote `paid` for a partial refund, which reads as settled in full and could downgrade an `authorized` payment | `0028` adds `partially_refunded`; the handler writes it |

The fifth finding of that pass is a deployment task, not a code task: the CSP is
still `Report-Only` until `CSP_ENFORCE=1`, so until then it reports rather than
blocks.

## When something breaks

`src/app/error.tsx` is the route error boundary and `src/app/global-error.tsx`
the last-resort one. The first renders inside the normal shell with translated
copy and a retry; the second replaces the layout, so it is inline, static and
English by design. Server code that talks to an external service treats a failed
call as "not available" rather than an exception: the auth lookup in
`src/middleware.ts` and the buyer check on `/orders/[id]` both catch, log, and
continue, because an auth outage should cost a sign-in prompt, not the site.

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
   than `ORPHAN_UPLOAD_DAYS` are removed by `/api/cron/cleanup`, which also drops
   `processed_events` claims older than `EVENT_RETENTION_DAYS` (90 by default;
   Stripe stops retrying an event after three days).
5. **Junk orders**: they are visible to staff only, cost nothing until a proof
   is sent, and the cleanup cron never deletes them — delete unpaid ones from
   the admin order page (paid orders must be kept for accounting).
