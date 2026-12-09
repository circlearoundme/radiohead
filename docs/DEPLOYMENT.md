# Deploying PrintHub

The app boots and serves the full ordering UX with no configuration. To make
accounts, payments, storage and email real, wire the integrations below.
After each step, check `GET /api/status` — it reports which integrations the
running server sees (booleans only, no secrets).

## 1. Supabase (auth, database, file storage)

1. Create a project at supabase.com (free tier works).
2. In the SQL editor, run every file in `supabase/migrations/` in numeric
   order (0001 → 0011). This creates the schema, RLS policies, the `place_order`
   function, the `artwork` storage bucket and the product catalog.
3. Copy Project URL and the anon key from Settings → API into Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only; never prefixed with NEXT_PUBLIC)
4. To make yourself an admin for `/admin`: create an account through the site
   sign-up, then in Supabase set `profiles.role = 'admin'` for your user row.
5. Verify: `/api/status` → `supabase: true`; sign up and see `/account` order
   history instead of the "not configured" message.

## 2. Stripe (authorize-then-capture checkout)

1. Create a Stripe account, take the **test** secret key: `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint pointing at `https://<your-domain>/api/webhooks/stripe`.
   Subscribe to: `checkout.session.completed`, `checkout.session.expired`,
   `payment_intent.payment_failed`, `charge.refunded`, `invoice.paid`,
   `invoice.payment_failed`. Copy the signing secret
   to `STRIPE_WEBHOOK_SECRET`.
3. Optional, B2B: from an awaiting-payment order's admin page, "Send Stripe
   invoice" emails the customer a hosted invoice with 14-day terms
   (`collection_method: send_invoice`). The `invoice.paid` webhook marks the
   order's payment paid; card checkout is disabled for invoiced orders.
4. Optional, Stripe Tax: register in Stripe (Settings → Tax), add
   `STRIPE_TAX_ENABLED=true`, and redeploy. While it is on, checkout line
   items are sent net and Stripe computes VAT / reverse-charge itself; while
   it is off (default), totals are charged as quoted with our own 21% VAT.
5. Pay with test card 4242 4242 4242 4242. The money flow: the session uses
   `capture_method: manual`, so checkout only authorizes; the order moves to
   `paid_on_hold`; when you approve the proof (customer click or the
   auto-approve cron) the PaymentIntent is captured; re-quoted jobs capture the
   smaller amount and Stripe releases the rest.
4. The auto-approve cron needs a scheduler that POSTs
   `/api/cron/auto-approve` with header `x-admin-token: $ADMIN_API_TOKEN`
   (Vercel Cron: add to vercel.json, or any external cron).
5. The artwork-retention cleanup is the same pattern: POST
   `/api/cron/cleanup` daily with the same admin token header. It deletes
   unattached uploads older than 7 days and artwork of completed orders older
   than 90 days (`ARTWORK_RETENTION_DAYS`, `ORPHAN_UPLOAD_DAYS`). Run it to
   honour the retention policy stated on `/legal/privacy`.
5. Verify: place an order → pay with the test card → order status shows
   "Paid, on hold"; an admin-uploaded proof moves it to `proof_sent`;
   approving captures.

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
- `NEXT_PUBLIC_VAT_RATE` (default 20), `NEXT_PUBLIC_DELIVERY_FEE_CENTS`
  (default 900), `NEXT_PUBLIC_MAX_FILE_MB` (default 500).

## Before real consumer orders (Lithuania/EU)

- Replace the placeholder imprint/terms/privacy text with lawyer-reviewed copy;
  the pages at `/legal/*` list exactly what is required.
- Fill in the real company details on `/legal/imprint`.
- The site is B2B-first but consumer sales must state the 14-day EU withdrawal
  right and its exemption for custom-printed goods (see `/legal/terms`).
