-- 0024: storage hardening, re-applied so a partial 0022 cannot hide.
--
-- 0022 closed the legacy `order-files` read policy and pinned the artwork
-- bucket to 50 MB inside a `set local role supabase_storage_admin` block.
-- `SET LOCAL` is only honoured inside a transaction block. Run through
-- `supabase db push` that holds; pasted into the SQL editor statement by
-- statement it does not, and then:
--
--   * DROP POLICY fails with "must be owner of table objects", and
--   * everything after it in that file (the bucket limit) never runs.
--
-- The profiles/organizations work above that block is unaffected either way,
-- but the storage half is worth confirming. This repeats both statements with
-- a session-scoped SET ROLE, which works in both contexts and is a no-op when
-- 0022 already applied cleanly.
--
-- Verify (expect no rows, then 52428800):
--   select policyname from pg_policies
--     where schemaname = 'storage' and tablename = 'objects'
--       and policyname = 'authenticated users can read order files';
--   select id, file_size_limit from storage.buckets where id = 'artwork';

set role supabase_storage_admin;

drop policy if exists "authenticated users can read order files" on storage.objects;

reset role;

update storage.buckets
set file_size_limit = 50 * 1024 * 1024
where id = 'artwork';
