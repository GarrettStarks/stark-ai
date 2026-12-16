-- A return is one item, or a bundle of items that share a code.

create table public.closet_returns (
  id uuid primary key default gen_random_uuid(),
  code text,
  return_by date,
  return_location_id uuid references public.closet_dropoff_locations (id) on delete set null,
  return_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint closet_returns_code_check check (
    code is null or (char_length(btrim(code)) between 1 and 120 and code = btrim(code))
  ),
  constraint closet_returns_notes_check check (return_notes is null or char_length(return_notes) <= 2000)
);

revoke all on table public.closet_returns from anon;
grant select, insert, update, delete on table public.closet_returns to authenticated;

alter table public.closet_items
  add column return_id uuid references public.closet_returns (id) on delete set null;

create index closet_items_return_id_idx
  on public.closet_items (return_id)
  where return_id is not null;

alter table public.closet_returns enable row level security;

create policy closet_returns_select on public.closet_returns
  for select to authenticated
  using (
    not exists (
      select 1 from public.closet_items
      where closet_items.return_id = closet_returns.id
    )
    or exists (
      select 1 from public.closet_items
      where closet_items.return_id = closet_returns.id
        and (not closet_items.gift_hidden or closet_items.gift_hidden_by = (select auth.uid()))
    )
  );

create policy closet_returns_insert on public.closet_returns
  for insert to authenticated
  with check (true);

create policy closet_returns_update on public.closet_returns
  for update to authenticated
  using (
    exists (
      select 1 from public.closet_items
      where closet_items.return_id = closet_returns.id
        and (not closet_items.gift_hidden or closet_items.gift_hidden_by = (select auth.uid()))
    )
  )
  with check (true);

create policy closet_returns_delete on public.closet_returns
  for delete to authenticated
  using (
    not exists (
      select 1 from public.closet_items
      where closet_items.return_id = closet_returns.id
    )
    or exists (
      select 1 from public.closet_items
      where closet_items.return_id = closet_returns.id
        and (not closet_items.gift_hidden or closet_items.gift_hidden_by = (select auth.uid()))
    )
  );

do $$
declare
  row record;
  created uuid;
begin
  for row in
    select id, return_by, return_location_id, return_notes
    from public.closet_items
    where status = 'returned' and return_id is null
  loop
    insert into public.closet_returns (return_by, return_location_id, return_notes)
    values (row.return_by, row.return_location_id, row.return_notes)
    returning id into created;
    update public.closet_items set return_id = created where id = row.id;
  end loop;
end $$;

create or replace function public.closet_return_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  created uuid;
begin
  if new.status = 'returned' and new.return_id is null then
    insert into public.closet_returns (return_by, return_location_id, return_notes)
    values (new.return_by, new.return_location_id, new.return_notes)
    returning id into created;
    new.return_id := created;
  elsif new.status is distinct from 'returned' and new.return_id is not null then
    new.return_id := null;
  end if;
  return new;
end;
$$;

create or replace function public.closet_return_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.return_id is not null and (tg_op = 'DELETE' or old.return_id is distinct from new.return_id) then
    delete from public.closet_returns
    where id = old.return_id
      and not exists (
        select 1 from public.closet_items where return_id = old.return_id
      );
  end if;
  return null;
end;
$$;

revoke all on function public.closet_return_sync() from public;
revoke all on function public.closet_return_cleanup() from public;

drop trigger if exists closet_items_return_sync on public.closet_items;
create trigger closet_items_return_sync
  before insert or update of status, return_id on public.closet_items
  for each row
  execute function public.closet_return_sync();

drop trigger if exists closet_items_return_cleanup on public.closet_items;
create trigger closet_items_return_cleanup
  after update of return_id or delete on public.closet_items
  for each row
  execute function public.closet_return_cleanup();

notify pgrst, 'reload schema';
