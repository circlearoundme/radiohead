-- 0017: place_order wrote the product SLUG into order_items.product_id,
-- a uuid column -- PostgreSQL has no implicit text->uuid assignment cast, so
-- every order placed through the app failed. Resolve the product by slug
-- (or uuid) inside the function and insert the real uuid.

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
  v_product uuid;
begin
  -- Accept the product slug (what the app sends) or a direct uuid.
  begin
    v_product := p_product_id::uuid;
  exception when others then
    select id into v_product from products where slug = p_product_id;
  end;
  if v_product is null then
    raise exception 'Unknown product: %', p_product_id;
  end if;

  insert into orders (id, buyer_id, status, payment_status, total_cents)
  values (gen_random_uuid(), v_buyer, 'awaiting_payment', 'pending', p_total_cents)
  returning id into v_id;

  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (v_id, v_product, p_quantity, p_specs, p_price_breakdown, p_unit_price_cents, p_total_cents);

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

-- CREATE OR REPLACE keeps the ACL, but restate it in case of a fresh
-- project. Supabase grants EXECUTE directly to anon/authenticated via
-- default privileges, so they must be named explicitly.
revoke all on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)
  from anon, authenticated, public;
grant execute on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)
  to service_role;
