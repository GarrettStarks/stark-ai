-- One closet item can hold other colors and related pieces.
-- A piece points at its master. A master cannot sit under another item.

alter table public.closet_items
  add column bundle_parent_id uuid references public.closet_items (id) on delete set null;

alter table public.closet_items
  add constraint closet_items_bundle_not_self
  check (bundle_parent_id is null or bundle_parent_id <> id);

create index closet_items_bundle_parent_id_idx
  on public.closet_items (bundle_parent_id);

create or replace function public.closet_bundle_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  parent_is_child boolean;
  has_children boolean;
begin
  if new.bundle_parent_id is null then
    return new;
  end if;

  if new.bundle_parent_id = new.id then
    raise exception 'An item cannot be bundled under itself.';
  end if;

  select bundle_parent_id is not null
    into parent_is_child
  from public.closet_items
  where id = new.bundle_parent_id;

  if parent_is_child is null then
    raise exception 'That bundle does not exist.';
  end if;

  if parent_is_child then
    raise exception 'Attach pieces to the main item, not to one that is already bundled.';
  end if;

  select exists (
    select 1 from public.closet_items where bundle_parent_id = new.id
  ) into has_children;

  if has_children then
    raise exception 'This item already has pieces bundled under it.';
  end if;

  return new;
end;
$$;

drop trigger if exists closet_items_bundle_guard on public.closet_items;

create trigger closet_items_bundle_guard
  before insert or update of bundle_parent_id on public.closet_items
  for each row
  execute function public.closet_bundle_guard();

revoke all on function public.closet_bundle_guard() from public;
grant execute on function public.closet_bundle_guard() to authenticated;

notify pgrst, 'reload schema';
