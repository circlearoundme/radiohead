-- 0021: shop-wide settings. Single row (id = 1), extend with columns as
-- settings are needed.

create table if not exists app_settings (
  id int primary key default 1,
  -- Orders below this total are priced up to the minimum (floor), both in
  -- the live configurator and on the server at order placement.
  min_order_cents int not null default 0,
  updated_at timestamptz not null default now()
);

alter table app_settings enable row level security;

-- The configurator needs the minimum on every product page, so anyone can
-- read; writes go through admin-guarded server actions (service role).
create policy "anyone can read settings"
  on app_settings for select
  to anon, authenticated
  using (true);

insert into app_settings (id, min_order_cents) values (1, 0)
on conflict (id) do nothing;
