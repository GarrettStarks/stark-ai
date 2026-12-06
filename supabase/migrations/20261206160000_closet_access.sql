-- Shared closet. Both signed-in accounts can read and write every item.
-- The private closet-photos bucket stays private; the app reads it with signed URLs.

revoke all on table public.closet_items from anon;

drop policy if exists closet_items_select on public.closet_items;
drop policy if exists closet_items_insert on public.closet_items;
drop policy if exists closet_items_update on public.closet_items;
drop policy if exists closet_items_delete on public.closet_items;

create policy closet_items_select on public.closet_items
  for select to authenticated
  using (true);

create policy closet_items_insert on public.closet_items
  for insert to authenticated
  with check (true);

create policy closet_items_update on public.closet_items
  for update to authenticated
  using (true)
  with check (true);

create policy closet_items_delete on public.closet_items
  for delete to authenticated
  using (true);

drop policy if exists closet_photos_select on storage.objects;
drop policy if exists closet_photos_insert on storage.objects;
drop policy if exists closet_photos_update on storage.objects;
drop policy if exists closet_photos_delete on storage.objects;

create policy closet_photos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'closet-photos');

create policy closet_photos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'closet-photos');

create policy closet_photos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'closet-photos')
  with check (bucket_id = 'closet-photos');

create policy closet_photos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'closet-photos');
