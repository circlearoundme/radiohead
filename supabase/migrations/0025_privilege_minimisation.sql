-- Privilege minimisation: clients read, the service role writes.
--
-- Every write in the app goes through a server action holding the service-role
-- key, which bypasses RLS *and* these grants (place_order is SECURITY DEFINER,
-- invoicing, proof approval and status changes are all service-role calls). The
-- only Supabase client that ever runs in a browser is the auth one
-- (src/lib/supabase/client.ts). So a client role needs SELECT on the tables its
-- policies read, and nothing else.
--
-- Several tables still carried INSERT/UPDATE/DELETE/TRUNCATE from Supabase's
-- default grants with no policy that could ever use them. That was not
-- exploitable -- RLS with no policy fails closed -- but a granted privilege is a
-- tripwire: it silently turns the next UPDATE policy somebody adds, however well
-- meant, into a working write path. 0016 hit this shape twice (profiles UPDATE,
-- orders INSERT) and 0022 a third time (organizations).
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public
  from anon, authenticated;

-- Same for tables the next migration creates: Supabase puts those default grants
-- on the schema, so revoking them per table would have to be repeated forever.
-- Objects created by `postgres` (which is what runs these migrations) inherit the
-- new default. A feature that really needs a client write has to say so.
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables
  from anon, authenticated;

-- handle_new_user() is the auth.users signup trigger: SECURITY DEFINER, inserts
-- into public.profiles. A trigger does not consult EXECUTE at fire time, so
-- revoking it costs nothing, and it takes a SECURITY DEFINER function off the
-- PostgREST surface. Calling it directly currently raises "trigger functions can
-- only be called as triggers", which is the only thing standing between a client
-- and an insert into profiles that bypasses the revoked privilege above.
revoke all on function public.handle_new_user() from anon, authenticated, public;

-- Verify (expect 0 rows, then t, t, t):
--   select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public' and c.relkind = 'r'
--      and (has_table_privilege('anon', c.oid, 'insert')
--        or has_table_privilege('authenticated', c.oid, 'update'));
--   select has_function_privilege('anon', 'public.handle_new_user()', 'execute');
--   select count(*) from products;             -- still readable: RLS decides rows
--   select has_table_privilege('anon', 'public.products', 'select');
