-- Demo orders for the admin panel. Run in the Supabase SQL editor.
-- Creates one guest order in "proof_sent" (authorized, proof waiting)
-- and one in "printing" with due dates, so the panel has something to show.
-- Safe to re-run: it also backfills tracking numbers on existing demo rows.

do $$
declare
  v_guest1 uuid := gen_random_uuid();
  v_guest2 uuid := gen_random_uuid();
  v_item1 uuid;
  v_item2 uuid;
begin
  insert into orders (id, status, payment_status, total_cents, guest_email, due_date, created_at)
  values (v_guest1, 'proof_sent', 'authorized', 4250, 'marija.demo@printhub.example', current_date + 3, now())
  returning id into v_guest1;

  -- order_items.product_id is a uuid referencing products.id, so resolve by slug.
  insert into order_items (id, order_id, product_id, quantity, specs, unit_price_cents, line_total_cents, price_breakdown)
  values (gen_random_uuid(), v_guest1, (select id from products where slug = 'flyers'), 250,
    '{"size":"A5 · 148 × 210 mm","stock":"250 g silk","finish":"Uncoated"}',
    17, 4250,
    '{"quantity":250,"unitPriceCents":17,"subtotalCents":4250,"turnaroundMultiplier":1,"totalCents":4250}');

  insert into order_events (order_id, status, note) values
    (v_guest1, 'awaiting_payment', 'Order placed, awaiting payment'),
    (v_guest1, 'paid_on_hold', 'Payment authorized, held until proof approval'),
    (v_guest1, 'proof_sent', 'Proof uploaded and emailed to the customer');

  insert into orders (id, status, payment_status, total_cents, guest_email, due_date, tracking_number, created_at)
  values (v_guest2, 'printing', 'paid', 13800, 'jonas.demo@printhub.example', current_date + 1, 'LT-2024-0001', now() - interval '2 days');

  insert into order_items (id, order_id, product_id, quantity, specs, unit_price_cents, line_total_cents, price_breakdown)
  values (gen_random_uuid(), v_guest2, (select id from products where slug = 'banners'), 2,
    '{"size":"100 × 150 cm","fixing":"Eyelets every 50 cm"}',
    6900, 13800,
    '{"quantity":2,"unitPriceCents":6900,"subtotalCents":13800,"turnaroundMultiplier":1,"totalCents":13800}');

  insert into order_events (order_id, status, note) values
    (v_guest2, 'awaiting_payment', 'Order placed, awaiting payment'),
    (v_guest2, 'paid_on_hold', 'Payment authorized, held until proof approval'),
    (v_guest2, 'proof_sent', 'Proof uploaded and emailed to the customer'),
    (v_guest2, 'proof_approved', 'Proof approved by customer; payment captured.'),
    (v_guest2, 'prepress_check', 'Status set to prepress_check by staff.'),
    (v_guest2, 'printing', 'Status set to printing by staff.');
end $$;

-- Backfill tracking number on demo orders created by an earlier run of this seed.
update orders
  set tracking_number = 'LT-2024-0001'
  where guest_email = 'jonas.demo@printhub.example'
    and status = 'printing'
    and tracking_number is null;
