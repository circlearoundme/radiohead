-- 0027: suppliers.
--
-- Products can be produced by more than one supplier (many-to-many), and the
-- admin order view lists the suppliers registered for the ordered product.
--
-- Numbered 0027 because 0026 is the catalog translation migration, which shipped
-- first; two files claiming one number means the shop cannot tell from
-- schema_migrations which one it has already applied.
-- Only the service role touches these tables: no policies, RLS on, and the
-- client roles lost all table privileges in 0025.

create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  email text,
  phone text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists product_suppliers (
  product_id uuid not null references products on delete cascade,
  supplier_id uuid not null references suppliers on delete cascade,
  primary key (product_id, supplier_id)
);

alter table suppliers enable row level security;
alter table product_suppliers enable row level security;

-- The client roles had their default table privileges removed in 0025
-- (alter default privileges), so an explicit grant is unnecessary; state the
-- intent anyway for fresh projects.
revoke all on suppliers, product_suppliers from anon, authenticated;
