-- 0012: guest checkout support + storage/IDOR hardening

-- Guests can receive emails: captured from the Stripe checkout session.
alter table orders add column if not exists guest_email text;

-- Track who registered an artwork file, for ownership checks.
alter table order_files add column if not exists created_by uuid default null;

-- place_order: link files only if they are unclaimed and owned by the caller
-- (or registered anonymously by a guest).
create or replace function public.place_order(
  p_product_id text,
  p_specs jsonb,
  p_quantity int,
  p_unit_price_cents int,
  p_total_cents int,
  p_price_breakdown jsonb,
  p_file_ids uuid[] default '{}',
  p_buyer uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_buyer uuid := coalesce(p_buyer, auth.uid());
  v_bad_files int;
begin
  insert into orders (id, buyer_id, status, payment_status, total_cents)
  values (gen_random_uuid(), v_buyer, 'awaiting_payment', 'pending', p_total_cents)
  returning id into v_id;

  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (v_id, p_product_id, p_quantity, p_specs, p_price_breakdown, p_unit_price_cents, p_total_cents);

  if coalesce(array_length(p_file_ids, 1), 0) > 0 then
    select count(*) into v_bad_files
    from order_files f
    where f.id = any(p_file_ids)
      and (
        f.order_id is not null
        or (v_buyer is not null and f.created_by is distinct from v_buyer)
      );

    if v_bad_files > 0 then
      raise exception 'Artwork files are not available for this order';
    end if;

    update order_files
    set order_id = v_id
    where id = any(p_file_ids)
      and order_id is null;
  end if;

  insert into order_events (order_id, status, note)
  values (v_id, 'awaiting_payment', 'Order placed, awaiting payment');

  return v_id;
end;
$$;

-- Storage: replace the permissive policies with per-prefix ones.
-- Authenticated users may only write and read objects under their own uid
-- prefix; anonymous uploads are confined to the guest- prefix and stay
-- subject to the bucket size limit and the app's rate limiting. The service
-- role bypasses RLS for staff and signed URLs.
set local role supabase_storage_admin;

drop policy if exists "anon can upload artwork" on storage.objects;
drop policy if exists "authenticated users can read artwork" on storage.objects;
drop policy if exists "anon can upload order files" on storage.objects;
drop policy if exists "authenticated users can read order-files" on storage.objects;

create policy "authenticated upload to own artwork prefix"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'artwork'
    and storage.foldername(name)[1] = auth.uid()::text
  );

create policy "guest upload to guest prefix"
  on storage.objects for insert
  to anon
  with check (
    bucket_id = 'artwork'
    and storage.foldername(name)[1] = 'guest'
  );

create policy "authenticated read own artwork prefix"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'artwork'
    and storage.foldername(name)[1] = auth.uid()::text
  );

reset role;

-- order_files RLS: buyers read only artwork for their own orders (unchanged),
-- but rows now carry created_by for the place_order ownership check.
