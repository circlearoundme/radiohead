insert into storage.buckets (id, name, public)
values ('order-files', 'order-files', false)
on conflict (id) do nothing;

-- storage.objects is owned by supabase_storage_admin; policies must be
-- created as that role. "set local" scopes the switch to this transaction.
set local role supabase_storage_admin;

alter table storage.objects enable row level security;

create policy "anon can upload order files"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'order-files');

create policy "authenticated users can read order files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'order-files');

reset role;
