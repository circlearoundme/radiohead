insert into storage.buckets (id, name, public, file_size_limit)
values (
  'artwork', 'artwork', false,
  coalesce(current_setting('app.max_file_mb', true)::bigint, 500) * 1024 * 1024
)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

alter table order_files
  alter column order_item_id drop not null,
  add column if not exists filename text,
  add column if not exists size_bytes bigint,
  add column if not exists content_type text,
  add column if not exists order_id uuid references orders(id) on delete set null;

set local role supabase_storage_admin;

create policy "anon can upload artwork"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'artwork');

create policy "authenticated users can read artwork"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'artwork');

reset role;
