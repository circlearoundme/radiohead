-- 0016: security hardening
-- C1  profiles.role self-promotion: any signed-in user could UPDATE their own
--     profile row (no with check, no column restriction) and set role='admin'.
-- C3  buyers could flip proof_sent -> proof_approved via REST, skipping payment
--     capture (no capture, no event, authorization expires uncaptured).
-- H1  signed-in users could INSERT orders with arbitrary status/payment values.
-- H2  the 8-arg place_order (0007) was created with default EXECUTE to PUBLIC,
--     unlike the 7-arg original (0006) which revoked it.

-- C1: the app never updates profiles client-side; role changes go through the
-- service role (admin panel). Drop the policy and revoke UPDATE.
drop policy if exists "users can update own profile" on profiles;
revoke update on public.profiles from anon, authenticated;

-- C3: proof approval runs only through the app (service role, with capture).
drop policy if exists "buyer can approve own proof" on orders;

-- H1: orders are created exclusively through place_order (security definer,
-- service role) which enforces server-side pricing; direct inserts are pure
-- attack surface.
drop policy if exists "users insert own orders" on orders;
revoke insert on public.orders from anon, authenticated;

-- H2: place_order must be callable only by the service role. Supabase's
-- default privileges grant EXECUTE on new functions DIRECTLY to anon and
-- authenticated (not via PUBLIC), so revoking from PUBLIC alone removes
-- nothing -- name the roles explicitly.
revoke all on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)
  from anon, authenticated, public;
grant execute on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)
  to service_role;

-- Drop the dead 7-arg overload from 0006 (replaced by the 8-arg in 0007).
drop function if exists public.place_order(text, jsonb, int, int, int, jsonb, uuid[]);

-- Verify (expect false):
--   select has_function_privilege('anon',
--     'public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)');
