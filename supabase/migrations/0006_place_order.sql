alter type order_status add value if not exists 'awaiting_payment' before 'received';

create or replace function public.place_order(
  p_product_id text,
  p_specs jsonb,
  p_quantity int,
  p_unit_price_cents int,
  p_total_cents int,
  p_price_breakdown jsonb,
  p_file_ids uuid[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into orders (id, buyer_id, status, payment_status, total_cents)
  values (gen_random_uuid(), auth.uid(), 'awaiting_payment', 'pending', p_total_cents)
  returning id into v_id;

  insert into order_items (order_id, product_id, quantity, specs, price_breakdown, unit_price_cents, line_total_cents)
  values (v_id, p_product_id, p_quantity, p_specs, p_price_breakdown, p_unit_price_cents, p_total_cents);

  if coalesce(array_length(p_file_ids, 1), 0) > 0 then
    update order_files
    set order_id = v_id
    where id = any(p_file_ids);
  end if;

  insert into order_events (order_id, status, note)
  values (v_id, 'awaiting_payment', 'Order placed, awaiting payment');

  return v_id;
end;
$$;

revoke all on function public.place_order(text, jsonb, int, int, int, jsonb, uuid[]) from public;
