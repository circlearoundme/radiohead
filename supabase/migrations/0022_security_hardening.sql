-- 0022: security hardening, second round (see docs/SECURITY_AUDIT.md).
--
-- C1  profiles never had RLS enabled: 0001 enables it on orders, order_items,
--     order_files, order_events, payments and org_members but not profiles,
--     and no later migration did either. Supabase grants anon/authenticated
--     full table privileges by default, so the public anon key could read
--     every profile (id, full_name, role) -- and, because 0016 only revoked
--     UPDATE, could DELETE its own row and INSERT it back with role='admin',
--     which is the app's entire authorization primitive.
--     The policy added in 0013 was inert for the same reason.
-- C2  organizations had neither RLS nor a policy: billing address, VAT id and
--     payment terms were readable and writable by anyone holding the anon key.
-- H2  the order-files storage policy from 0003 was never dropped (0012 used
--     the wrong name), so any authenticated user could read every object in
--     that bucket. The bucket is unused; its read policy goes away.
-- H4  the artwork bucket limit was 500 MB while the app advertises 50 MB
--     (NEXT_PUBLIC_MAX_FILE_MB), and the app-side check is client-side only.

-- C1: enable RLS and gate reads to the owner's own row. SELECT stays granted
-- to anon/authenticated on purpose: the orders/order_files/payments policies
-- read profiles in a subquery, and those expressions are evaluated with the
-- caller's privileges -- revoking SELECT would turn "no rows" into
-- "permission denied for table profiles".
alter table public.profiles enable row level security;

drop policy if exists "members read own profile" on public.profiles;
create policy "members read own profile"
  on public.profiles for select
  using (id = auth.uid());

-- INSERT/DELETE were never revoked (0016 handled UPDATE only).
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;

-- C2: nobody in the app touches organizations yet (the service role bypasses
-- RLS when a B2B UI arrives), so close it completely.
alter table public.organizations enable row level security;
revoke all on public.organizations from anon, authenticated;

-- H2: drop the surviving legacy read policy. The bucket stays in place (and
-- inaccessible) until it is verified empty, then it can be deleted.
set local role supabase_storage_admin;
drop policy if exists "authenticated users can read order files" on storage.objects;
reset role;

-- H4: match the bucket ceiling to the size the app promises.
update storage.buckets
set file_size_limit = 50 * 1024 * 1024
where id = 'artwork';

-- Verify (expect: 0 rows, 0 privileges, 50 MB):
--   select relname, relrowsecurity from pg_class
--     where relname in ('profiles', 'organizations');
--   select has_table_privilege('anon', 'public.profiles', 'insert');
--   select id, file_size_limit from storage.buckets where id = 'artwork';
