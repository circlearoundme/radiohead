# Security audit — sixth round: the silent-write class, finished

Scope: the review of the fifth round found that its central claim was still
untrue after the merge. `approve.ts`, the transition route and the invoicing
action all discarded `{ error }` from the writes that record money and state.
This round closes the class rather than the instances it happened to name, and
repairs two states that had no way out.

## W1 — The capture path reported success it did not have (fixed)

`approveAndCapture` discarded four writes: the revert when a capture fails, the
`payments.status = 'paid'` that records the money, the `orders.payment_status`
beside it, and the `order_events` line. A capture that landed while
`payments.status` stayed `authorized` produced no log line and no visible state;
only the next day's reconcile pass noticed. All four go through
`createWriteTracker` now, and a failure answers with what actually happened —
"the payment was captured, but the records did not update" — instead of a generic
error an operator would retry by capturing a second time.

The same shape was open in three more places, all closed here:
`POST /api/admin/orders/[id]/transition` (status write and audit line, both
discarded, handler always answered `{ ok: true }`), `setOrderStatus` (the history
line), `sendOrderInvoice` (the two writes after the invoice was already emailed),
and `createProduct` (the first size and pricing tier, without which the new
product is filtered out of the catalog and cannot be quoted).

## W2 — An approved order with an uncaptured payment was unreachable (fixed)

`approveAndCapture` only claimed orders in `proof_sent`, and the capture route
calls it directly. So the one state reconcile exists to repair — approved, money
not captured — could not be repaired by the operator looking at it; the daily
pass was the only route, up to 24 hours later. The claim now accepts
`proof_approved` while the payment is still `pending`, `authorized` or
`invoiced`, and excludes a settled payment so a second call cannot capture twice.
Stripe rejecting a duplicate capture with "already captured" is read as success,
the same rule `reconcile.ts` already applied.

## W3 — A failed proof send could not be retried (fixed)

The proof route wrote the `order_files` row before the order update. When the
update failed, it answered 503 "the proof was stored but the order was not
updated. Try again" — and the retry then hit 0028's unique index on
`storage_key`, which the route mapped to 409 "this file is already registered".
The remedy it printed could not work with that file. A `23505` whose row belongs
to *this* order with `role = 'proof'` is now treated as the retry it is; a key
belonging to another order or another role is still a conflict.

Two smaller contradictions in the same route:

- A downward re-quote wrote `orders.total_cents` and left
  `order_items.line_total_cents` at the old figure, so the admin page, the stats
  page and the invoice disagreed with the order about the same job. The line is
  written too. `payments.amount_cents` is deliberately not: it records what was
  authorized at Stripe, and the capture takes the smaller of the two.
- Its `storageKey` pattern allowed `%`, which `safeFileName` strips and the upload
  route rejects, so a key no uploader can produce was accepted. One pattern now.

## W4 — `deleteOrder` claimed a cascade that does not exist (fixed)

`order_files.order_id` is `on delete set null` (0005), not a cascade. The action
said "order_files rows cascade" and presented itself as full removal; deleting an
order in fact left every artwork row behind, unattached, which is exactly the
shape `guestMayPreview()` hands a signed URL to, until the cleanup cron collected
it a week later. The storage removal was also best-effort with its error
discarded. Both are now ordered and checked: remove the objects, delete the rows,
then the order, and refuse rather than half-delete when a step fails. A row
deleted without its object would leave an upload nothing could find again.

## W5 — The last admin could, in principle, be demoted (hardened)

Not reachable through the app today — an admin cannot demote themselves and an
admin account cannot be deleted — but two separate rules were standing where one
invariant belongs. `setUserRole` now refuses to demote the only admin, so
relaxing either of the other two cannot lock the panel.

## Verification for this pass

```bash
npx tsc --noEmit        # clean
npx eslint              # clean
npx vitest run          # 87 passed / 13 files (unchanged: no new pure helpers)
npx next build          # success
```

No new tests: everything here is a PostgREST write whose failure path needs a
database to exercise, and the repo has no route-handler test harness. The
behaviour is verified by inspection against `createWriteTracker`, whose own test
(`src/lib/db-write.test.ts`) covers the failure recording.

# Security audit — fifth round: money state, capability tokens, silent writes

Scope: every route handler, every server action, the Stripe webhook, the upload
path, all 30 migrations and storage policies, the consent banner, rate limiting
and CI. Static audit plus the local checks under "Verification"; no live Stripe
or Supabase project was available to this round.

The rounds before this one fixed what the code read. This one is about what the
code *claims*: an amount Stripe authorized versus an amount the order says, a
write that failed while the answer said success, a token in a URL, a consent
banner nobody consulted, and a capture that could be skipped without a trace.

## P1 — The charge and the order total were unrelated (fixed)

`allow_promotion_codes: true` on the Checkout session let any code reduce
`session.amount_total`, and the webhook wrote that number into
`payments.amount_cents` and advanced the order to `paid_on_hold` without ever
comparing it to `orders.total_cents`. Nothing in the shop offers a coupon, so
the setting only ever created a way to be paid less than the quote, with the
order page still showing the full price.

- The session no longer allows promotion codes. Re-enabling it needs a discount
  column and a reconciliation rule first.
- The handler now compares the two amounts and, on a mismatch, logs it and
  writes an `order_events` row naming both figures. The payment is still
  recorded, because the customer's money is real and dropping the event would
  leave a paid order stuck in `awaiting_payment`; the difference is what the
  desk reads before printing.

`buildOrderLines` had the same shape of bug in the other direction: the express
uplift was derived as `subtotal * multiplier - subtotal`, which is zero because
`subtotal` is already pieces only. Every express surcharge and every
minimum-order top-up therefore landed in one catch-all line called "Price
adjustment (re-quote)". `Quote` now carries `expressCents` and
`minOrderTopUpCents`, the courier fee stays its own line, and the remainder line
survives only for breakdowns stored before those fields existed.

## P2 — Invoicing was not idempotent (fixed)

`sendOrderInvoice` created the invoice with `idempotencyKey: invoice:<orderId>`
and then added line items in a loop with no key at all. A retry after a partial
failure, or two admins clicking at once, reused the same invoice and appended the
same items to it again, doubling what the customer owed. The `payments` insert
that guards the whole action discarded its error, so the guard was not durable
either.

Items are now keyed per `(invoice, position)`, and a failed `payments` insert is
reported instead of ignored. `0029` makes one payment row per order the schema's
job, so a duplicate insert answers 23505 rather than adding a third row. That
constraint also repairs three read paths: the webhook's
`.eq("order_id", …).maybeSingle()`, the invoice guard in `startCheckout`, and the
refund lookup, which all returned `null` (not a row) whenever an order had more
than one payment.

Invoicing and account deletion are now admin-only. `withAdmin` admits `staff` on
purpose, but `deleteUserAccount` never asked the narrower question, so a staff
login could erase a customer's account.

## P3 — A cancel left the card hold in place (fixed)

`canTransition` allows any non-terminal status to go to `canceled`, and nothing
in the codebase talked to Stripe about the payment that came with the order. The
authorization then sat there until Stripe expired it, or was captured by a later
mistake, and `deleteOrder` could remove the order entirely, cascading the
`payments` row away with it, so nothing recorded that money had ever been
authorized.

`releasePaymentOnCancel` now runs on every cancel, from both the transition route
and the `setOrderStatus` action:

- no payment row: nothing to do;
- an uncaptured authorization: `paymentIntents.cancel`, the payment and order are
  marked failed, and an `order_events` row says nothing was captured;
- a captured payment or an invoice: no money moves automatically, and the order's
  history gets a line telling staff to refund in Stripe;
- an order with any payment row can no longer be deleted at all.

## P4 — An approved order could keep an uncaptured payment forever (fixed)

`approveAndCapture` flips the order to `proof_approved` before it asks Stripe for
the money. That ordering is what makes concurrent callers safe, but a crash, a
function timeout or a Stripe 5xx between the two writes left the order approved
and `payments.status` still `authorized`, with nothing in the app looking at it
again. The hold expires after seven days and the job prints unpaid.

`modules/orders/reconcile.ts` walks approved orders whose payment is still
`authorized`, captures them through the same `captureAmountCents` ceiling, and
writes down what happened. A payment Stripe reports as already captured is
recorded as paid rather than retried forever. It runs as the second half of the
daily `/api/cron/auto-approve` pass; see the review note under "What review
changed" for why it is not a route of its own.

## P5 — A silent write, in the one place the pattern was already fixed (fixed)

The webhook writes through `createWriteTracker` so a failed PostgREST write
releases the idempotency claim and answers 503. The proof route, which emails the
buyer "your proof is ready" and moves the order to `proof_sent`, did not: both
writes discarded their errors, so a failed update told the customer to approve a
proof on an order still sitting in `paid_on_hold`. Both writes go through the
tracker now and a failure answers 503 without sending the mail.

Two more discarded results, same class, fixed in place: the Resend SDK resolves
`{ error }` for a rejected send and `sendTransactionalEmail` reported
`{ sent: true }` regardless, and the cleanup cron ignored its deletes inside a
`for(;;)` that only ended when a batch came back empty, so one permanently
failing row could hold the invocation until its timeout.

## P6 — The guest capability token was in the URL (fixed)

`?t=<access_token>` authorises a guest to read an order and approve its proof,
which captures the card. It travelled in the redirect after placement, in both
Stripe return URLs and in every in-app link, so it reached browser history,
referrers and product analytics. Sentry was already redacting it; nothing else
was.

- The browser that places an order now receives the token as an `httpOnly`,
  `sameSite=lax` cookie (`ot_<orderId>`, 30 days), set from the server action.
- `placeOrder` redirects to `/orders/<id>` with no token, and the Stripe success
  and cancel URLs carry none either.
- Arriving from an email link is the one case a URL token is unavoidable. The
  middleware stamps it into the cookie and redirects to the same URL without it,
  before any page renders; `startCheckout`, `approveProof` and the order pages
  read it through one helper (`resolveOrderToken`) that prefers the URL and falls
  back to the cookie.
- `strip-token-param.tsx` scrubs `?t=` from the address bar as a backstop for any
  path the middleware does not cover.

## P7 — The consent banner gated nothing (fixed)

`cookie-consent.tsx` wrote `localStorage['cookie-consent'] = 'accepted'` and no
code read it. `@vercel/analytics` mounted unconditionally in the root layout, so
it reported before the visitor answered anything, and the banner offered no way
to refuse.

The notice now stores `accepted` or `denied` through a small store
(`components/consent-store.ts`), `AnalyticsWithConsent` renders nothing until the
answer is `granted`, and the banner has a second button that records a refusal.
Error monitoring is still started before consent: it is the mechanism that would
notice a breach, it is configured with no cookies, no headers, no bodies, no
query strings and no user identity, and that decision is stated here rather than
left implicit.

## P8 — Hardening (fixed)

| Item | Was | Now |
| --- | --- | --- |
| Function default privileges | `0025` closed the table class only, so every new `SECURITY DEFINER` function started callable by `anon`. `0016`, `0017` and `0028` each had to restate the `place_order` revoke by hand | `0030` revokes the default `EXECUTE` grant for functions created later, the same treatment `0025` gave tables |
| Upload metadata | `/api/orders/files` stored the browser's `sizeBytes` and `contentType` as fact, and created the row before the object was known to exist | the object is listed first; its real size is what the row and the ceiling use, the declared values are kept in `validation` for comparison, and a stated size over the limit is refused |
| `deleteAsset` | removed the row and left a public PDF at its old URL | removes the object too, and logs when storage refuses |
| Dead statuses | `received` and `proof_approval` are enum values no edge leads to, and `STAFF_SETTABLE_STATUSES` offered them | both are named in `UNREACHABLE_STATUSES` and dropped from every list a human picks from; a test asserts nothing can transition into them |
| `/api/price` | read the whole catalog (products, options, rules) to price one product, unauthenticated, on every keystroke pause | `getProductBySlug` reads that product and its own options and rules |
| Upstash limiter | no timeout, so a hung Upstash added its latency to every limited route instead of falling back | 2s deadline, then the in-memory bucket |
| `/api/locale` cookie | no `Secure`, no `HttpOnly` | both set |
| Uptime | `/api/status` is admin-gated on purpose, so no monitor could use it | `/api/health` answers `{ ok: true }` and touches nothing |
| Refund on a non-PaymentIntent charge | compared `provider_ref` to `null`, matched nothing, reported success | says so in the log and skips the match |

## What was found and deliberately left

- **Auto-approval captures money nobody approved.** After `AUTO_APPROVE_DAYS`
  (3 by default) the cron captures the card for a proof the customer never
  answered. Silence is not consent under EU consumer law, and the fix is a policy
  decision, not a patch: either the customer is warned twice before the deadline
  and the terms say so, or the cron stops capturing. Left as it was.
- **A valid VAT ID does not zero the VAT.** `place-order` checks VIES and stores
  `specs.vatId`, and `tax.ts` applies `NEXT_PUBLIC_VAT_RATE` regardless, so an
  intra-community B2B sale is invoiced with 21% VAT. Fixing it means deciding the
  reverse-charge wording on the invoice and moving the rate onto the order.
- **Anonymous storage stays unbounded.** `0012` lets `anon` insert into
  `artwork`, and only the metadata route is rate limited; the tus endpoint is
  Supabase's. A quota needs a bucket policy or a usage alert, not app code.
- **`deleteOrder` still removes unpaid orders on a staff action.** Account
  deletion and invoicing are admin-only now; this one is desk work by design.
- **The RLS suite was not extended.** `supabase/tests/rls_test.sql` needs a live
  `SUPABASE_DB_URL`, which this round did not have. `0030` carries the query that
  proves its change.

## Verification for this pass

```bash
npx tsc --noEmit        # clean
npx eslint              # clean
npx vitest run          # 87 passed, 13 files (16 new: line labels, express split,
                        #   status lists, token URL handling)
npx next build          # success
```

The unit tests cover what the findings were about: `buildOrderLines` must name
the express uplift, must keep the named lines summing to `totalCents`, and must
fall back to the remainder line for a breakdown written before the split; the
quote must keep `subtotal + express + delivery = total`; the staff list must not
offer a status nothing can enter.

### What review changed before the merge

Six corrections, all in this pass's own files -- four of them places where the
round broke its own rule or measured the wrong thing:

- **The token was not persisted on the way in (P6).** Moving it from `?t=` to a
  cookie missed the case the `?t=` form exists for: a visitor arriving from an
  email link. The scrubber removed the parameter and no cookie was written, so a
  refresh read as "order not found" for the visitor's own order. The middleware
  now stamps the cookie and redirects to the clean URL before the page renders,
  and `resolveOrderToken` is the single reader. `order-cookie.test.ts` covers the
  URL cases, including the crawler-facing `/lt/` prefix.
- **The reconcile backoff measured order age, not approval time (P4).**
  `orders` has no approval timestamp, so `created_at < now() - 15 min` was true
  for every order the moment it was approved and gated nothing. It now skips
  orders with an `order_events` row from the last 15 minutes, which is also the
  backoff that stops a failing order being retried on every pass.
- **The new files repeated the silent-write class this round removed (P5).**
  `payment-release.ts` and `reconcile.ts` discarded their status writes. Both go
  through `createWriteTracker` now, `releasePaymentOnCancel` reports a `db`
  outcome the caller surfaces, and a capture whose recording failed counts as
  needing attention rather than as captured.
- **A chargeback was recorded as a refund (P1's class).** `0031` adds `disputed`
  to `payment_status`; the dispute handler writes that instead of `refunded`, and
  a cancellation of a disputed order asks for a manual decision instead of
  claiming nothing was charged.
- **A `23505` on the payment insert was ignored.** The row then kept pointing at
  the PaymentIntent the customer abandoned and no capture could use it. That path
  now refreshes the row the same way the retry branch does.
- **A third cron failed the deployment.** The reconcile pass was scheduled hourly
  as a third entry; the plan allows two a day and rejects the rest at deploy
  time. It now runs as the second half of `/api/cron/auto-approve` (the repair
  belongs after the approval that strands it anyway), which leaves `vercel.json`
  at two entries.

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

`supabase/tests/rls_test.sql` covers the database side: 25 assertions,
including the new profile/organization/storage-policy checks and, after `0027`,
the two supplier tables (no client privilege, RLS on with no policy, service role
still able to read them).

---

# Recheck after the merge (third pass)

A fresh pass over the merged state, started from `main`. It found one thing I
broke, one thing that had been masked, and two real defects in code the earlier
rounds had accepted as fine.

## R1 — The CI secret scan matched itself (fixed)

The gate added in the second round greps the tracked files for credential
patterns, and `.github/workflows/ci.yml` contains those patterns as text, so the
service-role-key alternative matched the workflow's own line: the job failed and
**lint, type check, unit tests, build and E2E were all skipped** — the three
commits of PR #89 were merged without CI ever validating them. The scan now
excludes the workflow directory, and this paragraph deliberately describes the
patterns instead of quoting them, because quoting one re-trips the scan.

Lesson, recorded here because it will recur: any self-referential check has to
exclude itself, and a red job that stops the pipeline is worse than no job
because it hides everything behind it.

## R2 — The RLS job reported green while skipping (fixed)

The second round "fixed" the `if:` that could not read `secrets` by moving the
URL to job-level `env` and gating the step. That works — but when
`SUPABASE_DB_URL` is not configured the step is skipped, and a job whose only
step is skipped still reports **success**. The first green `rls` run on PR #89
never ran a single query. A notice step now says so explicitly.

`SUPABASE_DB_URL` was not set in this repository, so
`supabase/tests/rls_test.sql` — every assertion, including the ones that prove
`profiles` is no longer world-readable — had not been executed against a live
database. **Resolved in the fourth pass:** the secret is configured (session
pooler), and the suite now runs on every push and pull request. First live run:
19 of 19 assertions passed, on 2026-12-09 (22 of 22 after F5).

F4 (fourth pass) closes the other half of this: the file used to *print* its
results, so even a real run only failed if a human read the output. The runner
now raises, and `docs/SECURITY.md` spells out the connection string.

## R3 — `proof_approved` could be set without capturing (fixed)

`/api/admin/orders/[id]/transition` wrote `status = 'proof_approved'` directly,
with no capture, while its own event note said "payment capture follows". Every
other path to that status (`approveProof`, the capture route, the auto-approve
cron) captures first, and `approveAndCapture` only accepts orders that are
still `proof_sent` — so once the status moved, the capture could never happen:
the authorization sat on the card until it expired and the job went to press
unpaid.

The admin UI made it likely rather than theoretical: on a `proof_sent` order it
offered "Approve proof" and "→ Proof approved" alongside "Approve + capture
payment", and the first two were the status-only ones.

Fix: the transition route routes `proof_approved` through `approveAndCapture`
(same call the capture route makes), and the UI has one action, labelled
"Approve + capture payment". `status = 'proof_approved'` now implies captured
on every path, which is what `modules/orders/status.ts` already assumed.

## R4 — Duplicate Stripe deliveries were answered 503 (fixed)

The webhook claims an event id with an insert into `processed_events`, then
checks `if (!claimed)`. But a repeat delivery does not return an empty row: it
raises a primary-key violation (23505), which fell into the
`if (claimError)` branch and produced a **503**. Side effects were still
safely skipped, but every duplicate told Stripe "try again", so it retried for
days — the opposite of the idempotency the code claims. 23505 is now
acknowledged with a 200.

## R5 — CSP would have dropped browser error reports (fixed)

`connect-src` allowed `https://*.ingest.sentry.io`, but hosted Sentry DSNs use
regional hosts (`o123.ingest.us.sentry.io`), which a single-label wildcard does
not match. Client-side Sentry would have gone silent the moment `CSP_ENFORCE=1`
was turned on. Now `https://*.sentry.io`.

## R6 — The storage half of `0022` may not have applied (mitigated by `0024`)

`0022` drops the legacy `order-files` read policy inside
`set local role supabase_storage_admin`. `SET LOCAL` only takes effect inside a
transaction block: through `supabase db push` it does, but pasted into the SQL
editor statement by statement it does not, and then the `DROP POLICY` fails with
"must be owner of table objects" **and the artwork bucket limit after it never
runs**. The profiles and organizations work earlier in the file is unaffected
either way.

`0024` repeats both storage statements with a session-scoped `SET ROLE`, which
works in both contexts and is a no-op if `0022` already applied cleanly. The
verification queries below are the authority on which case you are in.

## Reported, not changed

Three items were reported here and left alone. All three are fixed in the
fourth pass, which follows this section (F1: abandoned-order artwork,
F2: middleware on machine endpoints, F3: the `setOrderStatus` override).

## F5 — Clients kept write privileges no policy used (hardened by `0025`)

Supabase grants `INSERT/UPDATE/DELETE/TRUNCATE` on every new table to `anon` and
`authenticated`. Three migrations had to revoke specific ones by hand, each time
after an audit noticed a policy that made the privilege live: `0016` for
`profiles` UPDATE and `orders` INSERT, `0022` for all of `organizations`. The
grants the other eleven tables kept were harmless only because no policy existed
to use them — RLS with no policy fails closed, so an UPDATE matched no rows and
returned no error, which is exactly why nobody noticed.

That is a trap, not a bug: the next well-meaning `create policy ... for update`
becomes a working write path the moment it lands, and nothing in the schema says
otherwise. `0025` removes the class instead of the instances — no client role
holds a write privilege on any `public` table, and `alter default privileges`
applies the same to tables that do not exist yet.

Nothing in the app loses anything: the browser's only Supabase client is auth
(`src/lib/supabase/client.ts`), every write is a server action with the
service-role key, and RLS never needed a write privilege to evaluate a SELECT
policy. `0025` also revokes EXECUTE on `handle_new_user()` — a `SECURITY DEFINER`
trigger that inserts into `profiles`, exempt from the revoked privilege above for
as long as nobody could call it.

Three assertions pin it, so the class cannot come back quietly:

- `clients hold no write privileges` — loops over every `public` table and asks
  `has_table_privilege` for both client roles.
- `signup trigger is not callable by clients` — same question for the function.
- `anon can still read the catalog` — the positive control. Revoking too much is
  the other way this change can fail, and a suite that only asserts denials
  would call that success.

## Verification for this pass

```sql
-- R6: both expect 0 rows / 52428800.
select policyname from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and policyname = 'authenticated users can read order files';
select id, file_size_limit from storage.buckets where id = 'artwork';
```

```bash
# R2: assumes SUPABASE_DB_URL is exported and points at a disposable database.
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
```

Local checks: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`,
plus the secret-scan command from CI run against the tracked files.

---

## R7 — E2E had never run, and it was hiding a broken language switcher (fixed)

Every CI run on `main` died at the E2E step with "Executable doesn't exist at
.../chromium-1255/chrome-linux64/chrome": `npm ci` installs the Playwright
package but never its browsers, so the step failed on launch rather than on an
assertion. It took the whole job with it, for every run in the history.

With the browser installed, 18 of 21 specs passed and three failed on UI they
no longer matched (`landing` asserted a dictionary key nothing renders, `i18n`
clicked a switcher that moved into the drawer, `drawer` measured the panel
mid-animation). Fixing those left one real failure, and it was not a test
problem:

**The language switcher changed the URL without changing the language.** The
component set the locale cookie and called `router.push("/lt")`; the middleware
rewrites `/lt` to the route `/` renders, so the client router reused the cached
English payload. `waitForURL(/\/lt$/)` passed while the heading stayed
"Print that arrives when promised", and a reload at `/lt` rendered Lithuanian —
so the i18n data, the cookie and the rewrite were all fine, and only the client
navigation could not see the new value. The switcher now performs a document
navigation, which always re-renders on the server with the new cookie.

That is the argument for the CI fixes in this round, in one line: the pipeline
had been red for every run, so a user-visible regression sat in it unnoticed.

`playwright.config.ts` also keeps a trace on failure now, so the next one comes
with the DOM and the network instead of a bare assertion message.

# Recheck after the fixes (fourth pass)

Scope: the three items the third pass reported and did not change, plus the RLS
suite itself. No new findings — every change here closes something already
written down above. `0024_storage_policy_reapply.sql` was applied by hand at the
start of this pass, so R6 is confirmed rather than mitigated now.

## F1 — Abandoned-order artwork was never deleted (fixed)

`/api/cron/cleanup` deleted artwork in two cases: `ready` orders older than
`ARTWORK_RETENTION_DAYS`, and uploads never attached to an order (`order_id is
null`) older than `ORPHAN_UPLOAD_DAYS`. A canceled, failed or expired checkout
fell between the two: it has an order, so it is not an orphan, and it is not
`ready`, so its files were kept forever.

The intent of the first rule is "the customer may still need a reprint"; an
order that was never printed has no such claim, so it now gets the orphan
window instead, in one extra query that runs alongside the existing one:

```ts
.in("status", ["canceled", "payment_failed", "payment_expired"])
.lt("created_at", orphanCutoff)
```

Both result sets are merged through a `Set`, so an id matched by both is deleted
once, and the response gained `abandonedOrderArtworkDays` so an operator reading
the cron log can see which window applied. `/legal/privacy` needs no change: it
promises deletion after the retention window, and this only makes that truer.

## F2 — Middleware authenticated machine endpoints (fixed)

The matcher ran `/api/webhooks/stripe` and `/api/cron/*` through the same
`getUser()` call as a page load. Neither carries a session cookie, both verify
their caller themselves (Stripe signature, `CRON_SECRET`), and the round-trip
had two costs: latency on the Stripe path, and a Supabase auth outage becoming a
webhook outage — the one place where a missed request means a paid order that
never advances.

Both prefixes are now in the matcher's negative lookahead. The trade-off the
third pass hesitated over is real but small: these routes no longer get the
middleware's cookie refresh or CSP header, and neither reads cookies or renders
HTML. Everything else is still matched.

## F3 — `setOrderStatus` bypassed the state machine (fixed)

The admin override accepted any known status from any other, and could reach
`proof_approved` without capturing — the same hole R3 closed on the transition
route.

Two changes, deliberately at different layers:

- `setOrderStatus` sends `proof_approved` through `approveAndCapture` with
  `manualByStaff: true`, so the status cannot be set unless the capture
  succeeds. The override stays available (that is its purpose: unstick a job,
  mark a stuck print ready) but every other target must be a legal edge of
  `canTransition`, and an illegal one returns an explanation instead of writing.
- `ManualStatusForm` filters its options with the same `canTransition`, so the
  dropdown cannot offer a move the server will refuse. The current status stays
  in the list so the control still shows where the order is.

`payment_failed` and `payment_expired` were missing from the dropdown's list
entirely, which made the legal `payment_failed -> awaiting_payment` recovery
impossible from the UI; they are in it now.

## F4 — The RLS suite printed, but never failed (fixed)

`supabase/tests/rls_test.sql` is a PL/pgSQL function returning
`(check_name, result)`. CI ran it and the job passed whatever came back: a run
that returned `false` for every row was green. The file is now a runnable test.
A runner at the bottom creates two throwaway `auth.users` (fixed ids, so the
fixtures are reproducible; unique GoTrue token columns; `on conflict do
nothing`), calls the function, prints the table, and raises an exception naming
the failed assertions if any `result` is not true — which `ON_ERROR_STOP=1`
turns into a failed job. It then deletes the users, and `profiles` cascades.

That makes the whole thing unattended, which is what it always claimed to be:
before, it needed a human to read the rows and a second human to paste two real
user ids into it. `docs/SECURITY.md` now documents the connection string, which
is the part that is easy to get wrong: `postgres` role, session pooler on 5432
(direct is IPv6-only, transaction pooler breaks `SET ROLE` and the temp table),
URL-encoded password, `?sslmode=require`, disposable database.

### What the first live run found

Two defects in the suite itself, both invisible until `SUPABASE_DB_URL` existed,
both found on the first connection:

1. **`security definer` made the role switch impossible.** Postgres answers
   `cannot set parameter "role" within security-definer function`, and the whole
   file is a series of `set_config('role', 'anon' | 'authenticated', …)` calls.
   The attribute is gone: the function runs as the caller, which is a `postgres`
   connection anyway, and the header comment explains why it must stay that way.
   This is the class of bug the runner was added to catch — a test that had never
   executed, asserting against a database, and failing on line 28 the first time
   it did.
2. **Two assertions described a mechanism the schema does not use.** `anon
   cannot read organizations` counted rows, but `0022` revoked `SELECT` as well,
   so it raised `permission denied` instead of returning 0 — it asserts the
   privilege now. `buyer proof approval via DB is rejected` expected an
   exception, but `0016` dropped the only UPDATE policy `orders` ever had, so RLS
   fails closed and the statement silently updates nothing: the assertion checks
   the rows are untouched instead, which is the actual guarantee. Neither was a
   hole; both were a test asserting "how" instead of "what".
3. **The documented "session pooler" advice was right, and the failure mode was
   wrong.** The first secret was the direct host, which failed immediately with
   `connection to server at "db.<ref>.supabase.co" (2a05:d014:…) port 5432 failed:
   Network is unreachable` rather than hanging. `docs/SECURITY.md` now quotes the
   real message, and notes that `?sslmode=require` is optional — psql's `prefer`
   default already negotiates TLS with the pooler.

## Verification for this pass

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
# 22 rows, every result true, then: NOTICE: RLS: all 22 assertions passed
```

Run against the live project on 2026-12-09 (CI run 48312626082, `rls` job):

```
psql:supabase/tests/rls_test.sql:245: NOTICE:  RLS: all 19 assertions passed
   (that run predates F5; the suite is 25 assertions now, after 0027)
 anon cannot execute place_order           | t
 ...
 user reads own profile                    | t
(19 rows)
```

That is the first time the policies have been verified rather than asserted in
prose. The two throwaway users are deleted at the end of the run; the fixtures of
the runs that failed while the suite was being made runnable were removed by the
cleanup that now runs before them.

```
POST /api/cron/cleanup   with the CRON_SECRET bearer token
  -> artworkRetentionDays, abandonedOrderArtworkDays, orphanUploadDays,
     objectsDeleted, rowsDeleted
GET  /api/webhooks/stripe  -> reaches the handler (405), no middleware logs
POST /api/webhooks/stripe  -> 400 without a valid signature
```

Local checks: `npm run lint`, `npx tsc --noEmit`, `npx vitest run`,
`npm run build`.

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
