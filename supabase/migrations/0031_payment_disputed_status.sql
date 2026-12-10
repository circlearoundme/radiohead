-- 0031: `disputed` becomes a payment state of its own.
--
-- `charge.dispute.created` used to be unhandled, and the first pass at handling
-- it wrote `payments.status = 'refunded'`. That is not what happened: a
-- chargeback takes the money out of the account and may still be won or lost, so
-- a refund audit read a disputed charge as money already returned. It also wrote
-- `orders.payment_status = 'failed'`, the enum value for a payment that never
-- went through at all.
--
-- 0028 added `partially_refunded` for the same reason: the state should say what
-- happened. Nothing else changes; the existing values and their order stay.
alter type payment_status add value if not exists 'disputed' after 'partially_refunded';

-- Verify:
--   select enumlabel from pg_enum e
--     join pg_type t on t.oid = e.enumtypid
--    where t.typname = 'payment_status'
--    order by e.enumsortorder;
-- Expected: pending, authorized, partially_refunded, disputed, paid, invoiced,
-- refunded, failed.
