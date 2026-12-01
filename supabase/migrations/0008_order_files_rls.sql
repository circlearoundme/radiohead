drop policy if exists "org members read own order files" on order_files;

create policy "buyer reads own artwork files"
  on order_files for select
  using (
    role = 'artwork'
    and exists (
      select 1 from orders o
      where o.id = order_files.order_id
        and o.buyer_id = auth.uid()
    )
  );

create policy "staff read all order files"
  on order_files for select
  using (
    exists (
      select 1 from profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'staff')
    )
  );
