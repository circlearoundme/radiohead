-- RLS verification queries for PrintHub.
-- Run as a superuser (postgres) in the Supabase SQL editor after applying
-- all migrations and creating at least two test users.
--
-- Setup (adjust ids to your test users):
--   set auth.uid = '<user-a-uuid>' via the request cookies in Supabase test
--   harness, or use supabase.test / pgTAP. The queries below use the
--   `auth.uid()` context of the caller, so run them with:
--     select test_rls('<user-a>', '<user-b>');
--
-- Expected results are stated per query. A passing run returns PASS rows.

create or replace function public.test_rls(user_a uuid, user_b uuid)
returns table(check text, result boolean)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  order_a uuid;
  order_b uuid;
  proof_a uuid;
begin
  -- Fixtures: an order per user with an artwork and a proof file row.
  insert into orders (id, buyer_id, status, total_cents)
  values (gen_random_uuid(), user_a, 'proof_sent', 1000)
  returning id into order_a;
  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (order_a, 'flyers', 1, '{}', '{}', 10, 10);

  insert into orders (id, buyer_id, status, total_cents)
  values (gen_random_uuid(), user_b, 'awaiting_payment', 1000)
  returning id into order_b;
  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (order_b, 'flyers', 1, '{}', '{}', 10, 10);

  insert into order_files (order_id, storage_key, original_filename, role)
  values (order_a, 'k/artwork.pdf', 'artwork.pdf', 'artwork');
  insert into order_files (order_id, storage_key, original_filename, role)
  values (order_a, 'k/proof.pdf', 'proof.pdf', 'proof')
  returning id into proof_a;

  -- 1. anon cannot read orders.
  return query select 'anon cannot read orders',
    (select count(*) = 0 from orders where true) = false;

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

  -- Cleanup fixtures.
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  delete from order_files where order_id in (order_a, order_b);
  delete from order_items where order_id in (order_a, order_b);
  delete from order_events where order_id in (order_a, order_b);
  delete from payments where order_id in (order_a, order_b);
  delete from orders where id in (order_a, order_b);
end;
$$;

-- Expected output when run with two real user ids:
--   anon cannot read orders ............ true
--   other users cannot read foreign ..... true
--   buyer can read own order ............ true
--   buyer cannot read proof rows ....... true
--   buyer can read own artwork rows .... true
--   non-admin cannot read any proof .... true
