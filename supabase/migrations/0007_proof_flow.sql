alter type order_status add value if not exists 'paid_on_hold' before 'received';
alter type order_status add value if not exists 'proof_sent' before 'received';
alter type order_status add value if not exists 'proof_approved' before 'received';

alter type payment_status add value if not exists 'authorized' before 'paid';

alter table orders add column if not exists proof_sent_at timestamptz;

alter table order_files add column if not exists role text not null default 'artwork';

-- =====================================================================
-- STOP - run everything ABOVE this line first and let it commit, then
-- paste everything BELOW in a NEW query. Postgres refuses to reference a
-- newly added enum value inside the transaction that added it
-- ("unsafe use of new value").
-- =====================================================================

drop policy if exists "buyer can approve own proof" on orders;
create policy "buyer can approve own proof"
  on orders for update
  using (
    buyer_id = auth.uid()
    and status = 'proof_sent'
  )
  with check (
    buyer_id = auth.uid()
    and status = 'proof_approved'
  );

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
begin
  insert into orders (id, buyer_id, status, payment_status, total_cents)
  values (gen_random_uuid(), coalesce(p_buyer, auth.uid()), 'awaiting_payment', 'pending', p_total_cents)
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
