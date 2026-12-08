-- 0018: public order tracking access control.
-- The public /orders/[id] page loaded orders with the service role and no
-- ownership check -- anyone with the UUID (emailed links, logs, referrer
-- leakage) saw status, total, quantity and tracking number. Orders now carry
-- a per-order access token; unauthenticated reads must present it.

alter table orders
  add column if not exists access_token uuid not null default gen_random_uuid();

-- Note: the app creates orders through place_order (service role); the
-- column default assigns the token, no app change needed for creation.
-- Reading is enforced in the page, not by RLS, because both the buyer's
-- session and the token must be accepted while the page reads via the
-- service role.
