-- 0020: samples and templates -- admin-managed marketing assets shown on
-- /samples and /templates with a PDF download each.

create table if not exists assets (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('sample', 'template')),
  title text not null,
  description text,
  category text,
  file_key text,   -- storage key inside the public `assets` bucket
  file_name text,  -- original filename for display
  file_size bigint,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table assets enable row level security;

-- Public read of active assets; writes go through the service role only
-- (admin server actions + the admin-guarded upload route).
create policy "anyone can read active assets"
  on assets for select
  to anon, authenticated
  using (active);

-- Public bucket for the PDFs.
insert into storage.buckets (id, name, public, file_size_limit)
values ('assets', 'assets', true, 52428800)
on conflict (id) do update set public = true;

-- The bucket is public (anyone with a link can download); uploads happen
-- only through the admin-guarded API route with the service role, so no
-- insert policy is needed.
