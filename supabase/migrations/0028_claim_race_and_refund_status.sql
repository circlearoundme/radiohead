-- 0028: three fixes from the second security pass.
--
-- S2 -- place_order's artwork claim was a check followed by an update, with no
-- lock in between. Two concurrent placements carrying the same file id both
-- passed the check; the first update claimed the row, the second matched nothing
-- and returned normally, so the second order was created without its artwork and
-- without an error. The rows are locked before they are inspected, and the
-- update's row count is asserted, so a lost file is an error the caller sees.
--
-- S3 -- order_files had no uniqueness on storage_key. Registration is
-- client-driven: any anonymous caller who learns a key can POST it again and get
-- a second row for the same object, which made the admin job sheet ambiguous and
-- place_order's claim check answer a different question than intended. The
-- duplicates are folded first (the row attached to an order wins, then the
-- oldest), then the index is created.
--
-- S5 -- charge.refunded wrote "paid" for a partial refund, which reads as
-- "settled in full" and could downgrade an authorized (not yet captured)
-- payment. The enum gains `partially_refunded` so the state says what happened.

-- ---------------------------------------------------------------------------
-- S2: claim the artwork with a lock and an explicit row count.
-- ---------------------------------------------------------------------------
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
  v_expected int;
  v_claimed int;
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
    -- Lock every row this order wants before looking at it. A concurrent
    -- placement of the same id now blocks here instead of racing past the
    -- check, and when this lock is granted the re-read sees the other
    -- order's claim, so the violation below fires.
    perform 1 from order_files f where f.id = any(p_file_ids) for update;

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
    get diagnostics v_claimed = row_count;

    -- Every id must have been claimed, exactly once: a shorter count means one
    -- of the rows disappeared or belonged to somebody else, and returning the
    -- order id anyway would ship it without its artwork.
    select count(distinct x) into v_expected from unnest(p_file_ids) as x;
    if v_claimed <> v_expected then
      raise exception 'Artwork files are not available for this order';
    end if;
  end if;

  insert into order_events (order_id, status, note)
  values (v_id, 'awaiting_payment', 'Order placed, awaiting payment');

  return v_id;
end;
$$;

-- CREATE OR REPLACE keeps the ACL, but restate it in case of a fresh project.
revoke all on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)
  from anon, authenticated, public;
grant execute on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[], uuid)
  to service_role;

-- ---------------------------------------------------------------------------
-- S3: one row per stored object.
-- ---------------------------------------------------------------------------
with ranked as (
  select
    id,
    row_number() over (
      partition by storage_key
      order by (order_id is not null) desc, created_at asc
    ) as rn
  from order_files
)
delete from order_files
where id in (select id from ranked where rn > 1);

create unique index if not exists order_files_storage_key_uidx
  on order_files (storage_key);

-- ---------------------------------------------------------------------------
-- S5: a partial refund is its own state.
-- ---------------------------------------------------------------------------
alter type payment_status add value if not exists 'partially_refunded' after 'authorized';
