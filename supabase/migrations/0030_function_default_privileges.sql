-- 0030: functions get the same default-privilege treatment tables got in 0025.
--
-- `0025` stopped the next migration from shipping a publicly writable table: it
-- revoked the client roles' write privileges on every table in `public` and set
-- the same for tables created later. Functions were not covered, and Supabase's
-- default privileges grant EXECUTE on a new function to `anon` and
-- `authenticated` directly.
--
-- That is the class behind two findings in `docs/SECURITY_AUDIT.md`: the
-- 8-argument `place_order` was callable by anyone until `0016` revoked it, and
-- `handle_new_user()` stayed on the PostgREST surface until `0025`. Both were
-- fixed as instances, and `0017` and `0028` had to restate the `place_order`
-- revoke by hand because the default keeps coming back.
--
-- Existing functions keep whatever they were granted: this only closes the door
-- for the ones the next migration creates. A function that genuinely has to be
-- callable by a client has to say so, explicitly, in its own migration.
alter default privileges in schema public
  revoke execute on functions
  from anon, authenticated;

-- Verify (as the migration role, after creating a function in a scratch schema
-- or by reading the default ACL):
--   select defaclacl from pg_default_acl d
--     join pg_namespace n on n.oid = d.defaclnamespace
--    where n.nspname = 'public' and d.defaclobjtype = 'f';
-- Expected: no entry granting anon=EXECUTE or authenticated=EXECUTE.
