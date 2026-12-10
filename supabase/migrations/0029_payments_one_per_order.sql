-- 0029: one payment row per order.
--
-- `0001` made `provider_ref` unique and left `order_id` free to repeat, so the
-- same order could carry several payment rows. Every reader in the app uses
-- `.eq("order_id", …).maybeSingle()`, and PostgREST answers a single-row read
-- that matches two rows with an error, not a row: `null` came back, the webhook
-- concluded "no payment recorded yet" and inserted a third row. The same shape
-- broke the invoice guard in `startCheckout` and the refund lookup in the
-- `charge.refunded` handler, which is why a refund could silently match nothing.
--
-- Which duplicate survives: the row that made the most progress (a captured
-- payment is the record that matters, a failed attempt is the one that does
-- not), newest first on a tie. `provider_ref` of the survivor is kept, so any
-- Stripe object still points at it.
with ranked as (
  select
    id,
    row_number() over (
      partition by order_id
      order by
        case status
          when 'paid' then 7
          when 'partially_refunded' then 6
          when 'refunded' then 5
          when 'invoiced' then 4
          when 'authorized' then 3
          when 'pending' then 2
          else 1
        end desc,
        created_at desc
    ) as rn
  from payments
)
delete from payments
where id in (select id from ranked where rn > 1);

create unique index if not exists payments_order_id_uidx
  on payments (order_id);

-- Verify (expect 0 rows):
--   select order_id, count(*) from payments group by order_id having count(*) > 1;
