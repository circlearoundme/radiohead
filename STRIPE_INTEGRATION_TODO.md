# Stripe Integration TODO

This file is the single source of truth for the Stripe Checkout integration
state and remaining setup steps. It reflects the Checkout Studio
configuration `hosted_web_0001` (Hosted Stripe Checkout, web origin).

## Values to Replace

None. This is an existing integration (Scenario A): `mode`, `success_url`,
`cancel_url` and `line_items` already use real, application-generated values in
[src/modules/payments/gateway.ts](src/modules/payments/gateway.ts) and
[src/modules/orders/checkout.ts](src/modules/orders/checkout.ts). No
placeholder values remain.

## Configured Parameters

These parameters were configured in Checkout Studio and are now set in the
Checkout Session creation call.

**Files containing these parameters:**
- [src/modules/payments/gateway.ts](src/modules/payments/gateway.ts)

| Parameter | Value |
|-----------|-------|
| ui_mode | `hosted_page` (Stripe SDK 23.2.0 ≥ 21.0.0; versions below 21.0.0 must use `hosted`) |
| billing_address_collection | `auto` |
| phone_number_collection | `{ enabled: true }` |
| automatic_tax | `{ enabled: false }` (removed from the call; VAT stays our own 21% calculation) |
| allow_promotion_codes | `true` |
| consent_collection | `{ terms_of_service: "required" }` |
| name_collection | `{ individual: { enabled: true }, business: { enabled: true, optional: true } }` |
| submit_type | `auto` |
| integration_identifier | `hosted_web_0001` (session metadata) |
| origin_context | `web` (session metadata) |

**Parameters removed** (Studio settings now unset, or conflicting):

| Parameter | Previous value | Reason |
|-----------|----------------|--------|
| tax_id_collection | `{ enabled: true }` | Tax ID collection is a Studio setting that is now unset. |
| automatic_tax (conditional) | env-gated `{ enabled: true }` | Automatic tax is now disabled in Studio. |

**Kept, unchanged** (application configuration): `mode: "payment"`,
`payment_intent_data.capture_method: "manual"` (authorize-then-capture),
`customer_creation: "always"`, `success_url`, `cancel_url`, `line_items`
(built from the priced order), `metadata.orderId`, idempotency key.

**Not included by design:** `payment_method_collection` — the product is a
one-time charge (`mode: "payment"`), and that parameter only applies to
subscription mode.

## Setup and next steps

1. **Terms of service URL (required before first live test).**
   `consent_collection.terms_of_service: "required"` needs a terms URL on the
   account: Stripe Dashboard → Settings → Team and information → Public
   information. Set it to https://printhub.lt/terms (or the current domain).
   Without it, Checkout Session creation fails with an error about the missing
   terms of service link.

2. **Promotion codes (optional).** `allow_promotion_codes: true` is on. Create
   codes in Dashboard → Discounts, or set the parameter to `false` if you do
   not want discounts yet.

3. **Environment variables** (Vercel → Settings → Environment Variables):
   - `STRIPE_SECRET_KEY` — secret API key (`sk_live_...` in live mode)
   - `STRIPE_WEBHOOK_SECRET` — signing secret of the webhook endpoint
   - `NEXT_PUBLIC_SITE_URL` — the public site URL, used for success/cancel URLs
   Never commit keys; they are read from the environment only
   ([.env.example](.env.example) documents the names).

4. **Webhook endpoint** must subscribe to: `checkout.session.completed`,
   `checkout.session.expired`, `payment_intent.payment_failed`,
   `charge.refunded`, `invoice.paid`, `invoice.payment_failed`.

5. **How the flow works:** configurator → order placed (`awaiting_payment`)
   → customer clicks Pay → server creates a hosted Checkout Session
   (manual capture, one session per order via idempotency key) → Stripe
   authorizes on completion (order → `paid_on_hold`) → proof approved → the
   PaymentIntent is captured. B2B orders can instead be invoiced from admin
   ("Send Stripe invoice", 14-day terms).

6. **Testing:** use card 4242 4242 4242 4242, any future expiry, any CVC, in
   Stripe test mode. Verify the webhook deliveries return 200 in Dashboard →
   Developers → Webhooks.

7. **Consent data:** the customer's terms acceptance is available as
   `session.consent.terms_of_service === "accepted"` in the
   `checkout.session.completed` webhook if you want to log it against the
   order.

## Resources

- Stripe support: https://support.stripe.com
- Stripe docs: https://docs.stripe.com/mcp
- Deployment guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
