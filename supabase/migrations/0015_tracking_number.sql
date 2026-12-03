-- 0015: parcel tracking number for shipped/ready orders
alter table orders add column if not exists tracking_number text;
