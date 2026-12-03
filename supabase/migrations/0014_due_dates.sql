-- 0014: due dates for the capacity view
alter table orders add column if not exists due_date date;

create index if not exists orders_due_date_idx on orders (due_date) where due_date is not null;
