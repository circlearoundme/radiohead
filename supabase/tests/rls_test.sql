-- RLS verification for PrintHub. Runs unattended; the whole file is the test.
--
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
--
-- It needs a connection *as the `postgres` role*, and it writes: two throwaway
-- auth users, their profiles (via the signup trigger), an order each and a few
-- order_files rows. Everything it creates it also removes, so it is safe to
-- re-run — but point it at a disposable or branch database, not production.
--
-- The function is the assertions; the runner at the bottom of this file calls
-- it, prints the table and raises if any row is not true, so CI fails instead
-- of printing a nice list nobody reads.
--
-- The function is deliberately *not* `security definer`, even though it inserts
-- into auth.users: Postgres refuses `set_config('role', ...)` inside a
-- security-definer function ("cannot set parameter \"role\" within
-- security-definer function"), and switching to anon/authenticated is the
-- entire point. It runs as the caller instead, which is why the connection has
-- to be `postgres` in the first place.
--
-- The ids below are fixed so the fixtures are reproducible.

create or replace function public.test_rls(user_a uuid, user_b uuid)
returns table(check_name text, result boolean)
language plpgsql
set search_path = public, auth
as $$
declare
  order_a uuid;
  order_b uuid;
  proof_a uuid;
begin
  -- Leftovers from a run that failed: the whole call is one statement, so an
  -- error rolls back its own cleanup and leaves its orders behind. order_files
  -- goes first -- its order_id is `on delete set null`, so deleting the order
  -- would strand the row instead of removing it.
  delete from order_files
    where order_id in (select id from orders where buyer_id in (user_a, user_b));
  delete from orders where buyer_id in (user_a, user_b);

  -- Fixtures: an order per user with an artwork and a proof file row.
  insert into orders (id, buyer_id, status, total_cents)
  values (gen_random_uuid(), user_a, 'proof_sent', 1000)
  returning id into order_a;
  -- order_items.product_id is a uuid (products.id), never a slug.
  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (order_a, (select id from products where slug = 'flyers'), 1, '{}', '{}', 10, 10);

  insert into orders (id, buyer_id, status, total_cents)
  values (gen_random_uuid(), user_b, 'awaiting_payment', 1000)
  returning id into order_b;
  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (order_b, (select id from products where slug = 'flyers'), 1, '{}', '{}', 10, 10);

  insert into order_files (order_id, storage_key, original_filename, role)
  values (order_a, 'k/artwork.pdf', 'artwork.pdf', 'artwork');
  insert into order_files (order_id, storage_key, original_filename, role)
  values (order_a, 'k/proof.pdf', 'proof.pdf', 'proof')
  returning id into proof_a;

  -- 1. anon cannot read orders.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', null, true);
  return query select 'anon cannot read orders',
    (select count(*) from orders) = 0;

  -- 2. user_b cannot read user_a's orders.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_b::text)::text, true);
  return query select 'other users cannot read foreign orders',
    (select count(*) from orders where id = order_a) = 0;

  -- 3. user_a can read their own order.
  perform set_config('request.jwt.claims', json_build_object('sub', user_a::text)::text, true);
  return query select 'buyer can read own order',
    (select count(*) from orders where id = order_a) = 1;

  -- 4. buyer can read own artwork but NOT the proof row.
  return query select 'buyer cannot read proof rows',
    (select count(*) from order_files where order_id = order_a and role = 'proof') = 0;
  return query select 'buyer can read own artwork rows',
    (select count(*) from order_files where order_id = order_a and role = 'artwork') = 1;

  -- 5. only staff/admin reach proof rows.
  return query select 'non-admin cannot read any proof row',
    (select count(*) from order_files where role = 'proof') = 0;

  -- 6. (C1) a user reads only their own profile row and cannot update it.
  return query select 'user reads own profile',
    (select count(*) from profiles where id = user_a) = 1;
  return query select 'user cannot read another profile',
    (select count(*) from profiles where id = user_b) = 0;
  begin
    update profiles set role = 'admin' where id = user_a;
    return query select 'profile role update is rejected', false;
  exception when others then
    return query select 'profile role update is rejected', true;
  end;
  return query select 'authenticated cannot insert profiles',
    has_table_privilege('authenticated', 'public.profiles', 'insert') = false;
  return query select 'authenticated cannot delete profiles',
    has_table_privilege('authenticated', 'public.profiles', 'delete') = false;

  -- 7. (H1) a user cannot insert orders directly.
  begin
    insert into orders (id, buyer_id, status, payment_status, total_cents)
    values (gen_random_uuid(), user_a, 'printing', 'paid', 1);
    return query select 'direct order insert is rejected', false;
  exception when others then
    return query select 'direct order insert is rejected', true;
  end;

  -- 8. (C3) Two independent things stop a buyer from setting proof_approved
  -- themselves: 0016 dropped the only UPDATE policy orders ever had (RLS fails
  -- closed, the UPDATE matches no row and raises nothing) and 0025 revoked the
  -- UPDATE privilege outright (permission denied). Which one fires depends on
  -- whether 0025 has been applied, so both are accepted here and the assertion is
  -- the invariant that holds either way -- the rows are untouched, for the buyer's
  -- own order as well as somebody else's.
  begin
    update orders set status = 'proof_approved' where id = order_a;
    update orders set status = 'proof_approved' where id = order_b;
  exception
    when insufficient_privilege then null;
  end;
  perform set_config('role', 'postgres', true);
  return query select 'buyer proof approval via DB is rejected',
    (select status from orders where id = order_a) = 'proof_sent'
    and (select status from orders where id = order_b) = 'awaiting_payment';

  -- 9. (H2) anon cannot execute place_order. The three-argument form is the
  -- one that takes a text signature; the two-argument one only takes an oid and
  -- is rejected by the parser here.
  return query select 'anon cannot execute place_order',
    has_function_privilege('anon', 'public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)', 'execute') = false;

  -- 10. (C1/C2) anon reads nothing from profiles or organizations.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', null, true);
  return query select 'anon cannot read any profile',
    (select count(*) from profiles) = 0;
  -- 0022 revoked SELECT as well as INSERT, so counting rows raises
  -- "permission denied" instead of returning 0. The privilege is the assertion.
  return query select 'anon cannot read organizations',
    has_table_privilege('anon', 'public.organizations', 'select') = false;
  return query select 'anon has no organizations privilege',
    has_table_privilege('anon', 'public.organizations', 'insert') = false;

  -- Back to the owner for the catalog/storage assertions below: storage.buckets
  -- is itself RLS-gated for anon.
  perform set_config('role', 'postgres', true);

  -- 11. (H2) the legacy order-files read policy is gone from storage.objects.
  return query select 'legacy order-files read policy is dropped',
    (select count(*) from pg_policies
      where schemaname = 'storage'
        and tablename = 'objects'
        and policyname = 'authenticated users can read order files') = 0;

  -- 12. (H4) the artwork bucket ceiling matches the app's advertised limit.
  return query select 'artwork bucket limit is 50 MB',
    (select file_size_limit from storage.buckets where id = 'artwork') = 52428800;

  -- 13. (F5) no public table takes a write from a client role. Every write goes
  -- through a server action with the service role, which bypasses grants, so the
  -- only thing this can break is code that was relying on a policy nobody meant
  -- to rely on.
  return query select 'clients hold no write privileges',
    not exists (
      select 1
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relkind = 'r'
         and (
           has_table_privilege('anon', c.oid, 'insert')
           or has_table_privilege('anon', c.oid, 'update')
           or has_table_privilege('anon', c.oid, 'delete')
           or has_table_privilege('anon', c.oid, 'truncate')
           or has_table_privilege('authenticated', c.oid, 'insert')
           or has_table_privilege('authenticated', c.oid, 'update')
           or has_table_privilege('authenticated', c.oid, 'delete')
           or has_table_privilege('authenticated', c.oid, 'truncate')
         )
    );

  -- 14. (F5) the signup trigger is SECURITY DEFINER and writes profiles; a
  -- trigger does not need EXECUTE, so no client role should hold it.
  return query select 'signup trigger is not callable by clients',
    not exists (
      select 1
        from pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and p.proname = 'handle_new_user'
         and (
           has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute')
         )
    );

  -- 15. Positive control for the two above: revoking writes must not have taken
  -- the catalog away from a signed-out visitor -- the product pages read it with
  -- the anon key and RLS, not the service role.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', null, true);
  return query select 'anon can still read the catalog',
    (select count(*) from products) > 0;

  -- 16. (0027) Suppliers are service-role only: the migration revokes every
  -- privilege from the client roles. Asked through the catalog instead of by
  -- selecting as anon, because "permission denied" would abort the run rather
  -- than fail one row.
  perform set_config('role', 'postgres', true);
  return query select 'clients hold no suppliers privilege',
    not exists (
      select 1
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relname in ('suppliers', 'product_suppliers')
         and (
           has_table_privilege('anon', c.oid, 'select')
           or has_table_privilege('authenticated', c.oid, 'select')
         )
    );

  -- 17. (0027) RLS is on for both tables and no policy exists. That pair is what
  -- makes 16 survive the accident it is there to catch: a future migration that
  -- grants SELECT back still returns no row, because nothing is permitted by
  -- policy.
  return query select 'suppliers tables have RLS enabled and no policy',
    (select count(*)
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relname in ('suppliers', 'product_suppliers')
        and c.relrowsecurity) = 2
    and not exists (
      select 1
        from pg_policies
       where schemaname = 'public'
         and tablename in ('suppliers', 'product_suppliers')
    );

  -- 18. Positive control for the two above: row-level security with no policy
  -- denies everyone, including the admin panel, so the service role must still
  -- hold read privileges on both tables. Skipped where the role does not exist
  -- (a plain Postgres database rather than Supabase).
  return query select 'service role can read suppliers',
    not exists (select 1 from pg_roles where rolname = 'service_role')
    or (
      has_table_privilege('service_role', 'public.suppliers', 'select')
      and has_table_privilege('service_role', 'public.product_suppliers', 'select')
    );

  -- Cleanup fixtures.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  delete from order_files
    where order_id in (select id from orders where buyer_id in (user_a, user_b));
  -- order_items, order_events and payments cascade from orders.
  delete from orders where buyer_id in (user_a, user_b);
end;
$$;

-- A passing run prints 25 rows and every result is true:
--   anon can still read the catalog
--   anon cannot execute place_order
--   anon cannot read any profile
--   anon cannot read orders
--   anon cannot read organizations
--   anon has no organizations privilege
--   artwork bucket limit is 50 MB
--   authenticated cannot delete profiles
--   authenticated cannot insert profiles
--   buyer can read own artwork rows
--   buyer can read own order
--   buyer cannot read proof rows
--   buyer proof approval via DB is rejected
--   clients hold no suppliers privilege
--   clients hold no write privileges
--   direct order insert is rejected
--   legacy order-files read policy is dropped
--   non-admin cannot read any proof row
--   other users cannot read foreign orders
--   profile role update is rejected
--   service role can read suppliers
--   signup trigger is not callable by clients
--   suppliers tables have RLS enabled and no policy
--   user cannot read another profile
--   user reads own profile

-- =====================================================================
-- Runner: fixtures, assertions, cleanup.
-- =====================================================================

-- Two throwaway users. The on_auth_user_created trigger (migration 0004)
-- creates their profiles rows, which the profile assertions rely on. The token
-- columns carry unique values because they are unique in GoTrue.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, confirmation_token, recovery_token,
  email_change_token_new, email_change
)
values
  (
    '00000000-0000-4000-8000-0000000000a1',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rls-suite-a@example.test', 'x',
    now(), now(), now(),
    gen_random_uuid()::text, gen_random_uuid()::text,
    gen_random_uuid()::text, gen_random_uuid()::text
  ),
  (
    '00000000-0000-4000-8000-0000000000b2',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'rls-suite-b@example.test', 'x',
    now(), now(), now(),
    gen_random_uuid()::text, gen_random_uuid()::text,
    gen_random_uuid()::text, gen_random_uuid()::text
  )
on conflict (id) do nothing;

drop table if exists rls_results;

create temp table rls_results as
  select * from public.test_rls(
    '00000000-0000-4000-8000-0000000000a1',
    '00000000-0000-4000-8000-0000000000b2'
  );

select check_name, result from rls_results order by check_name, result;

do $$
declare
  failed int;
  names text;
begin
  select count(*) filter (where result is not true),
         string_agg(check_name, '; ') filter (where result is not true)
    into failed, names
    from rls_results;

  if failed > 0 then
    raise exception 'RLS: % assertion(s) failed: %', failed, names;
  end if;

  raise notice 'RLS: all % assertions passed', (select count(*) from rls_results);
end;
$$;

-- Throwaway users go too; profiles cascade from auth.users.
delete from auth.users
where id in (
  '00000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-0000000000b2'
);
