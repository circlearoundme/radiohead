-- 0019: Stripe webhook idempotency.
-- Retries and concurrent deliveries could duplicate order_events entries and
-- confirmation emails. Each processed event id is recorded once; repeat
-- deliveries short-circuit before touching any table.

create table if not exists processed_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

-- No policies: anon/authenticated get nothing by default; the webhook writes
-- with the service role.
alter table processed_events enable row level security;
