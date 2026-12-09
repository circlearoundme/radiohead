-- 0023: admin audit trail.
--
-- Role changes and destructive admin actions left no trace beyond the order
-- event log, so a compromised or careless admin account was invisible after
-- the fact. Writes go through the service role; there are no policies, so
-- nothing but the service role can read or write it.

create table if not exists admin_audit (
  id bigserial primary key,
  actor uuid,
  action text not null,
  target text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_created_at_idx
  on admin_audit (created_at desc);

alter table admin_audit enable row level security;
