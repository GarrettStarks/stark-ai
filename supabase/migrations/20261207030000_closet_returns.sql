-- Return details for an item: a shared dropoff list, a note, and private photos or PDFs.

create table public.closet_dropoff_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint closet_dropoff_locations_name_check check (char_length(btrim(name)) between 1 and 80 and name = btrim(name))
);

create unique index closet_dropoff_locations_name_lower_idx
  on public.closet_dropoff_locations (lower(name));

revoke all on table public.closet_dropoff_locations from anon;

alter table public.closet_dropoff_locations enable row level security;

create policy closet_dropoff_locations_select on public.closet_dropoff_locations
  for select to authenticated
  using (true);

create policy closet_dropoff_locations_insert on public.closet_dropoff_locations
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy closet_dropoff_locations_update on public.closet_dropoff_locations
  for update to authenticated
  using (true)
  with check (true);

create policy closet_dropoff_locations_delete on public.closet_dropoff_locations
  for delete to authenticated
  using (true);

alter table public.closet_items
  add column return_location_id uuid references public.closet_dropoff_locations (id) on delete set null,
  add column return_notes text;

alter table public.closet_items
  add constraint closet_items_return_notes_check
  check (return_notes is null or char_length(return_notes) <= 2000);

create index closet_items_return_location_id_idx
  on public.closet_items (return_location_id)
  where return_location_id is not null;

create table public.closet_return_files (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.closet_items (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  content_type text not null,
  byte_size integer not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint closet_return_files_name_check check (char_length(btrim(file_name)) between 1 and 180),
  constraint closet_return_files_path_check check (storage_path = item_id::text || '/' || id::text),
  constraint closet_return_files_size_check check (byte_size > 0 and byte_size <= 10485760),
  constraint closet_return_files_type_check check (
    content_type = any (array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
  )
);

create index closet_return_files_item_id_idx on public.closet_return_files (item_id);

revoke all on table public.closet_return_files from anon;

alter table public.closet_return_files enable row level security;

create policy closet_return_files_select on public.closet_return_files
  for select to authenticated
  using (
    exists (
      select 1
      from public.closet_items
      where closet_items.id = closet_return_files.item_id
    )
  );

create policy closet_return_files_insert on public.closet_return_files
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.closet_items
      where closet_items.id = closet_return_files.item_id
    )
  );

create policy closet_return_files_delete on public.closet_return_files
  for delete to authenticated
  using (
    exists (
      select 1
      from public.closet_items
      where closet_items.id = closet_return_files.item_id
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'closet-return-files',
  'closet-return-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
);

create policy closet_return_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'closet-return-files'
    and public.closet_photo_visible(name)
  );

create policy closet_return_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'closet-return-files'
    and public.closet_photo_visible(name)
    and cardinality(storage.foldername(name)) = 1
  );

create policy closet_return_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'closet-return-files'
    and public.closet_photo_visible(name)
  );

notify pgrst, 'reload schema';
