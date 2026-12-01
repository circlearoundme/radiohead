create type user_role as enum ('admin', 'buyer', 'staff');
create type order_status as enum ('received', 'prepress_check', 'proof_approval', 'printing', 'ready');
create type payment_status as enum ('pending', 'paid', 'invoiced', 'refunded', 'failed');

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  billing_address text,
  vat_id text,
  payment_terms_days int not null default 0,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  role user_role not null default 'buyer',
  created_at timestamptz not null default now()
);

create table org_members (
  org_id uuid not null references organizations on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  primary key (org_id, user_id)
);

create table products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  base_price_cents int not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table product_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products on delete cascade,
  name text not null,
  value text not null,
  price_modifier_cents int not null default 0,
  unique (product_id, name, value)
);

create table pricing_rules (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products on delete cascade,
  min_quantity int not null,
  max_quantity int not null,
  unit_price_cents int not null
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references organizations,
  buyer_id uuid references profiles,
  status order_status not null default 'received',
  payment_status payment_status not null default 'pending',
  total_cents int not null,
  currency text not null default 'EUR',
  created_at timestamptz not null default now()
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  product_id uuid not null references products,
  quantity int not null,
  specs jsonb not null,
  price_breakdown jsonb not null,
  unit_price_cents int not null,
  line_total_cents int not null
);

create table order_files (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references order_items on delete cascade,
  storage_key text not null,
  original_filename text not null,
  page_count int,
  page_size text,
  validation jsonb,
  created_at timestamptz not null default now()
);

create table order_events (
  id bigserial primary key,
  order_id uuid not null references orders on delete cascade,
  status order_status not null,
  note text,
  actor uuid,
  created_at timestamptz not null default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders on delete cascade,
  provider text not null default 'stripe',
  provider_ref text not null unique,
  amount_cents int not null,
  status payment_status not null default 'pending',
  created_at timestamptz not null default now()
);

create index order_events_order_id_idx on order_events (order_id);
create index orders_org_id_idx on orders (org_id);

alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_files enable row level security;
alter table order_events enable row level security;
alter table payments enable row level security;
alter table org_members enable row level security;

create policy "org members read own orders"
  on orders for select
  using (
    org_id in (select org_id from org_members where user_id = auth.uid())
    or exists (select 1 from profiles where id = auth.uid() and role = 'staff')
    or buyer_id = auth.uid()
  );

create policy "users insert own orders"
  on orders for insert
  with check (buyer_id = auth.uid() or org_id in (select org_id from org_members where user_id = auth.uid()));

create policy "org members read own order items"
  on order_items for select
  using (
    exists (
      select 1 from orders o
      where o.id = order_id
        and (o.buyer_id = auth.uid()
             or o.org_id in (select org_id from org_members where user_id = auth.uid())
             or exists (select 1 from profiles where id = auth.uid() and role = 'staff'))
    )
  );

create policy "org members read own order files"
  on order_files for select
  using (
    exists (
      select 1
      from order_items i
      join orders o on o.id = i.order_id
      where i.id = order_item_id
        and (o.buyer_id = auth.uid()
             or o.org_id in (select org_id from org_members where user_id = auth.uid())
             or exists (select 1 from profiles where id = auth.uid() and role = 'staff'))
    )
  );

create policy "org members read own order events"
  on order_events for select
  using (
    exists (
      select 1 from orders o
      where o.id = order_id
        and (o.buyer_id = auth.uid()
             or o.org_id in (select org_id from org_members where user_id = auth.uid())
             or exists (select 1 from profiles where id = auth.uid() and role = 'staff'))
    )
  );

create policy "org members read own payments"
  on payments for select
  using (
    exists (
      select 1 from orders o
      where o.id = order_id
        and (o.buyer_id = auth.uid()
             or o.org_id in (select org_id from org_members where user_id = auth.uid())
             or exists (select 1 from profiles where id = auth.uid() and role = 'staff'))
    )
  );

create policy "members read own memberships"
  on org_members for select
  using (user_id = auth.uid() or exists (select 1 from profiles where id = auth.uid() and role = 'staff'));

create policy "members read own profile"
  on profiles for select
  using (id = auth.uid() or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'staff'));
