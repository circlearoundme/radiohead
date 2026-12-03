-- 0013: fix infinite recursion in the profiles SELECT policy.
--
-- The old policy granted access with:
--   using (id = auth.uid() or exists (
--     select 1 from profiles p where p.id = auth.uid() and p.role = 'staff'))
--
-- The EXISTS branch queries "profiles" from within a policy ON "profiles",
-- which Postgres rejects at read time with:
--   ERROR: infinite recursion detected in policy for relation "profiles"
-- Every user-scoped read of the table returned zero rows, which made the
-- admin guard report "norole" for admins. Staff/admin reads of all profiles
-- happen through the service role (bypassing RLS), so the recursive branch
-- is simply removed.

drop policy if exists "members read own profile" on profiles;

create policy "members read own profile"
  on profiles for select
  using (id = auth.uid());
