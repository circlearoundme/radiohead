create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create policy "users can update own profile"
  on profiles for update
  using (id = auth.uid());

alter table orders drop policy "users insert own orders";
create policy "users insert own orders"
  on orders for insert
  with check (
    buyer_id = auth.uid()
    or org_id in (select org_id from org_members where user_id = auth.uid())
  );
