# Deploying PrintHub

The app boots and serves the full ordering UX with no configuration. To make
accounts, payments, storage and email real, wire the integrations below.
After each step, sign in as an admin and check `GET /api/status` — it reports
which integrations the running server sees (booleans only, no secrets). The
endpoint answers 401 to anyone without an admin session.

Read [SECURITY.md](SECURITY.md) before the first real order: it lists the
Supabase dashboard settings (MFA for admins, password policy, backups) that the
code cannot enforce.

## 1. Supabase (auth, database, file storage)

1. Create a project at supabase.com (free tier works).
2. In the SQL editor, run every file in `supabase/migrations/` in numeric
   order (0001 → 0031). This creates the schema, RLS policies, the `place_order`
   function, the storage buckets and the product catalog. `0022`, `0023`, `0024`,
   `0025` through `0028` are the security-hardening, audit, storage-policy,
   privilege-minimisation, catalog-translation, supplier and claim-race
   migrations — do not skip them. `0027` adds `suppliers` and `product_suppliers`; the shop registers
   them on `/admin/products/<slug>`, and they are optional (a product with no
   supplier still orders normally). `0028` locks the artwork claim in
   `place_order`, makes `order_files.storage_key` unique and adds
   `partially_refunded` to the `payment_status` enum; it deletes duplicate
   `order_files` rows first, keeping the one attached to an order.
   `0029` makes `payments` one row per order (it folds any duplicates first,
   keeping the row that made the most progress) so a single-row read cannot come
   back ambiguous -- **it deletes rows, so take a backup or a
   `create table payments_backup as select * from payments;` first on a live
   project**. `0030` revokes the default `EXECUTE` grant on future `public`
   functions from `anon` and `authenticated`, the function equivalent of what
   `0025` did for tables. `0031` adds `disputed` to `payment_status`, so a
   chargeback stops being recorded as a refund.
   `0026` also seeds the Lithuanian taglines, descriptions and option labels for
   the eight products the catalog ships with. `supabase/tests/rls_test.sql` verifies the policies
   afterwards; `docs/SECURITY.md` has the `SUPABASE_DB_URL` it needs.
3. Copy Project URL and the anon key from Settings → API into Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only; never prefixed with NEXT_PUBLIC)
4. To make yourself an admin for `/admin`: create an account through the site
   sign-up, then in Supabase set `profiles.role = 'admin'` for your user row.
5. Verify: sign in as the admin you just promoted, then `/api/status` →
   `supabase: true`; sign up and see `/account` order history instead of the
   "not configured" message.

## 2. Stripe (authorize-then-capture checkout)

1. Create a Stripe account, take the **test** secret key: `STRIPE_SECRET_KEY`.
2. Set the account's **Terms of service URL** (Dashboard → Settings → Business →
   Public information). The session asks the customer for explicit consent
   (`consent_collection.terms_of_service: "required"`), and without a terms URL
   on the account, creating a Checkout Session fails with an error about the
   missing link. Use the URL of `/legal/terms`.
3. Add a webhook endpoint pointing at `https://<your-domain>/api/webhooks/stripe`.
   Subscribe to: `checkout.session.completed`, `checkout.session.expired`,
   `payment_intent.payment_failed`, `charge.refunded`, `invoice.paid`,
   `invoice.payment_failed`. Copy the signing secret
   to `STRIPE_WEBHOOK_SECRET`.
4. Optional, B2B: from an awaiting-payment order's admin page, "Send Stripe
   invoice" emails the customer a hosted invoice with 14-day terms
   (`collection_method: send_invoice`). The `invoice.paid` webhook marks the
   order's payment paid; card checkout is disabled for invoiced orders.
5. Pay with test card 4242 4242 4242 4242. The money flow: the session uses
   `capture_method: manual`, so checkout only authorizes; the order moves to
   `paid_on_hold`; when you approve the proof (customer click or the
   auto-approve cron) the PaymentIntent is captured; re-quoted jobs capture the
   smaller amount and Stripe releases the rest.
6. The auto-approve cron needs a scheduler that POSTs
   `/api/cron/auto-approve` with `Authorization: Bearer $CRON_SECRET`
   (`vercel.json` already schedules it; set `CRON_SECRET` in the project).
   `x-admin-token: $ADMIN_API_TOKEN` is still accepted as a fallback for an
   external scheduler. Both are compared in constant time, and neither is
   accepted anywhere else in the app.
7. The artwork-retention cleanup is the same pattern: POST
   `/api/cron/cleanup` daily with the same credential. Point
   `ARTWORK_RETENTION_DAYS` and `ORPHAN_UPLOAD_DAYS` at the values promised on
   `/legal/privacy`. It deletes unattached uploads older than 7 days and artwork
   of completed orders older than 90 days (`ARTWORK_RETENTION_DAYS`,
   `ORPHAN_UPLOAD_DAYS`), and prunes the webhook's `processed_events` claims
   (`EVENT_RETENTION_DAYS`, 90 by default). Run it to honour the retention policy
   stated on `/legal/privacy`.
8. Verify: place an order → pay with the test card → order status shows
   "Paid, on hold"; an admin-uploaded proof moves it to `proof_sent`;
   approving captures.

The session is built in `src/modules/payments/gateway.ts`. What it sets, and
why, when you reconfigure it:

| Parameter | Value | Note |
| --- | --- | --- |
| `ui_mode` | `hosted_page` | Requires Stripe SDK ≥ 21 (this repo is on 23); older versions spell the value `hosted` |
| `billing_address_collection` | `auto` | Collected only when the payment method needs it |
| `phone_number_collection` | `{ enabled: true }` | The shop calls about artwork problems |
| `name_collection` | individual, and business optional | B2B invoices need the company name |
| `allow_promotion_codes` | `true` | Create codes under Dashboard → Discounts, or set it to `false` |
| `submit_type` | `auto` | Stripe picks "Pay" or "Book" from the account |
| `automatic_tax` | never enabled | Totals are charged as quoted: VAT-inclusive, from our own 21% calculation. To move tax to Stripe, enable automatic tax in the dashboard **and** add the parameter here |
| `tax_id_collection` | not set | A Studio setting that is now off; enabling it changes what the customer is asked for |
| `capture_method` | `manual` | Authorize-then-capture: money moves when the proof is approved |
| `customer_creation` | `always` | Every payer gets a Stripe customer, so refunds and invoices have somewhere to land |
| `payment_method_collection` | not set | Applies to subscription mode only |


## 3. Resend (transactional email)

1. Create a Resend account, verify your sending domain, create an API key:
   `RESEND_API_KEY`, `EMAIL_FROM` (e.g. "PrintHub <hello@yourdomain.com>").
2. Emails sent: proof uploaded (with an approve link) and approval confirmation.
   Transactional only, no marketing.

## 4. Optional

- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` — shared rate-limit
  buckets (falls back to per-instance in-memory buckets).
- `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` — error tracking.
- `NEXT_PUBLIC_SITE_URL` — absolute URLs in checkout redirects and emails.
- `CSP_ENFORCE=1` — turns the Content-Security-Policy from Report-Only into an
  enforcing header. Roll it out as described in [SECURITY.md](SECURITY.md).
- `SHOP_NOTIFICATION_EMAIL` — where "new order" heads-ups go; unset means none.
- `NEXT_PUBLIC_VAT_RATE` (default 20), `NEXT_PUBLIC_DELIVERY_FEE_CENTS`
  (default 900), `NEXT_PUBLIC_MAX_FILE_MB` (default 500).

## Before real consumer orders (Lithuania/EU)

- Replace the placeholder imprint/terms/privacy text with lawyer-reviewed copy;
  the pages at `/legal/*` list exactly what is required.
- Fill in the real company details on `/legal/imprint`.
- The site is B2B-first but consumer sales must state the 14-day EU withdrawal
  right and its exemption for custom-printed goods (see `/legal/terms`).
