-- Inspo briefs are shared by both signed-in accounts, like the closet.
-- Photos and links are the request. Product rows are suggestions to review.

create table public.closet_inspo (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint closet_inspo_description_check check (
    char_length(btrim(description)) between 1 and 2000
    and description = btrim(description)
  )
);

create table public.closet_inspo_files (
  id uuid primary key default gen_random_uuid(),
  inspo_id uuid not null references public.closet_inspo (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  content_type text not null,
  byte_size integer not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint closet_inspo_files_name_check check (char_length(btrim(file_name)) between 1 and 180),
  constraint closet_inspo_files_path_check check (storage_path = inspo_id::text || '/' || id::text),
  constraint closet_inspo_files_size_check check (byte_size > 0 and byte_size <= 10485760),
  constraint closet_inspo_files_type_check check (
    content_type = any (array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
  )
);

create index closet_inspo_files_inspo_id_idx on public.closet_inspo_files (inspo_id);

create table public.closet_inspo_links (
  id uuid primary key default gen_random_uuid(),
  inspo_id uuid not null references public.closet_inspo (id) on delete cascade,
  url text not null,
  label text,
  created_at timestamptz not null default now(),
  constraint closet_inspo_links_url_check check (
    char_length(url) between 8 and 2000
    and url ~* '^https?://[^[:space:]]+$'
  ),
  constraint closet_inspo_links_label_check check (
    label is null or (char_length(btrim(label)) between 1 and 80 and label = btrim(label))
  )
);

create index closet_inspo_links_inspo_id_idx on public.closet_inspo_links (inspo_id);

create table public.closet_inspo_products (
  id uuid primary key default gen_random_uuid(),
  inspo_id uuid not null references public.closet_inspo (id) on delete cascade,
  url text not null,
  name text,
  image_url text,
  price numeric,
  currency text not null default 'USD',
  notes text,
  vote text,
  wishlist_item_id uuid references public.closet_wishlist (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint closet_inspo_products_url_check check (
    char_length(url) between 8 and 2000
    and url ~* '^https?://[^[:space:]]+$'
  ),
  constraint closet_inspo_products_name_check check (name is null or char_length(btrim(name)) between 1 and 200),
  constraint closet_inspo_products_image_check check (
    image_url is null
    or (char_length(image_url) between 8 and 2000 and image_url ~* '^https?://[^[:space:]]+$')
  ),
  constraint closet_inspo_products_price_check check (price is null or price >= 0),
  constraint closet_inspo_products_currency_check check (char_length(currency) between 3 and 8),
  constraint closet_inspo_products_notes_check check (notes is null or char_length(notes) <= 2000),
  constraint closet_inspo_products_vote_check check (vote is null or vote = any (array['up', 'down']))
);

create index closet_inspo_products_inspo_id_idx on public.closet_inspo_products (inspo_id);

revoke all on table public.closet_inspo from anon;
revoke all on table public.closet_inspo_files from anon;
revoke all on table public.closet_inspo_links from anon;
revoke all on table public.closet_inspo_products from anon;

grant select, insert, update, delete on table public.closet_inspo to authenticated;
grant select, insert, update, delete on table public.closet_inspo_files to authenticated;
grant select, insert, update, delete on table public.closet_inspo_links to authenticated;
grant select, insert, update, delete on table public.closet_inspo_products to authenticated;

alter table public.closet_inspo enable row level security;
alter table public.closet_inspo_files enable row level security;
alter table public.closet_inspo_links enable row level security;
alter table public.closet_inspo_products enable row level security;

create policy closet_inspo_select on public.closet_inspo
  for select to authenticated
  using (true);

create policy closet_inspo_insert on public.closet_inspo
  for insert to authenticated
  with check (true);

create policy closet_inspo_update on public.closet_inspo
  for update to authenticated
  using (true)
  with check (true);

create policy closet_inspo_delete on public.closet_inspo
  for delete to authenticated
  using (true);

create policy closet_inspo_files_select on public.closet_inspo_files
  for select to authenticated
  using (true);

create policy closet_inspo_files_insert on public.closet_inspo_files
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy closet_inspo_files_delete on public.closet_inspo_files
  for delete to authenticated
  using (true);

create policy closet_inspo_links_select on public.closet_inspo_links
  for select to authenticated
  using (true);

create policy closet_inspo_links_insert on public.closet_inspo_links
  for insert to authenticated
  with check (true);

create policy closet_inspo_links_delete on public.closet_inspo_links
  for delete to authenticated
  using (true);

create policy closet_inspo_products_select on public.closet_inspo_products
  for select to authenticated
  using (true);

create policy closet_inspo_products_insert on public.closet_inspo_products
  for insert to authenticated
  with check (true);

create policy closet_inspo_products_update on public.closet_inspo_products
  for update to authenticated
  using (true)
  with check (true);

create policy closet_inspo_products_delete on public.closet_inspo_products
  for delete to authenticated
  using (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'closet-inspo',
  'closet-inspo',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
);

create policy closet_inspo_objects_select on storage.objects
  for select to authenticated
  using (bucket_id = 'closet-inspo');

create policy closet_inspo_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'closet-inspo'
    and cardinality(storage.foldername(name)) = 1
  );

create policy closet_inspo_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'closet-inspo');

grant insert on table public.closet_wishlist to authenticated;

drop policy if exists closet_wishlist_insert on public.closet_wishlist;

create policy closet_wishlist_insert on public.closet_wishlist
  for insert to authenticated
  with check (
    belongs_to = any (array['Garrett', 'Crystal'])
    and not gift_hidden
    and gift_hidden_by is null
  );

notify pgrst, 'reload schema';
