-- A hidden gift stays visible only to the person who hid it.

alter table public.closet_items
  add column gift_hidden boolean not null default false,
  add column gift_hidden_by uuid references auth.users (id) on delete set null;

alter table public.closet_items
  add constraint closet_items_gift_hidden_by_check
  check (
    (not gift_hidden and gift_hidden_by is null)
    or (gift_hidden and gift_hidden_by is not null)
  );

create or replace function public.closet_photo_visible(object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select not gift_hidden or gift_hidden_by = auth.uid()
    from public.closet_items
    where id::text = split_part(object_name, '/', 1)
  ), true);
$$;

revoke all on function public.closet_photo_visible(text) from public;
grant execute on function public.closet_photo_visible(text) to authenticated;

drop policy if exists closet_items_select on public.closet_items;
drop policy if exists closet_items_insert on public.closet_items;
drop policy if exists closet_items_update on public.closet_items;
drop policy if exists closet_items_delete on public.closet_items;

create policy closet_items_select on public.closet_items
  for select to authenticated
  using (not gift_hidden or gift_hidden_by = auth.uid());

create policy closet_items_insert on public.closet_items
  for insert to authenticated
  with check (
    (not gift_hidden and gift_hidden_by is null)
    or (gift_hidden and gift_hidden_by = auth.uid())
  );

create policy closet_items_update on public.closet_items
  for update to authenticated
  using (not gift_hidden or gift_hidden_by = auth.uid())
  with check (
    (not gift_hidden and gift_hidden_by is null)
    or (gift_hidden and gift_hidden_by = auth.uid())
  );

create policy closet_items_delete on public.closet_items
  for delete to authenticated
  using (not gift_hidden or gift_hidden_by = auth.uid());

drop policy if exists closet_photos_select on storage.objects;
drop policy if exists closet_photos_update on storage.objects;
drop policy if exists closet_photos_delete on storage.objects;

create policy closet_photos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'closet-photos' and public.closet_photo_visible(name));

create policy closet_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'closet-photos' and public.closet_photo_visible(name))
  with check (bucket_id = 'closet-photos' and public.closet_photo_visible(name));

create policy closet_photos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'closet-photos' and public.closet_photo_visible(name));

notify pgrst, 'reload schema';
