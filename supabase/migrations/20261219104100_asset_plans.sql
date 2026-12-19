-- Planned purchases: acquisition plans, income/net-worth milestones, and media.

create table if not exists public.asset_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  asset_type text not null default 'other',
  make text,
  model text,
  target_price numeric(14, 2),
  target_date date,
  acquisition_plan text,
  notes text,
  status text not null default 'planned',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint asset_plans_name_check
    check (char_length(btrim(name)) between 1 and 120 and name = btrim(name)),
  constraint asset_plans_type_check
    check (asset_type = any (array['vehicle', 'equipment', 'home', 'other'])),
  constraint asset_plans_price_check
    check (target_price is null or (target_price >= 0 and target_price < 100000000000)),
  constraint asset_plans_status_check
    check (status = any (array['planned', 'acquired', 'dropped'])),
  constraint asset_plans_make_check
    check (make is null or (char_length(btrim(make)) between 1 and 80 and make = btrim(make))),
  constraint asset_plans_model_check
    check (model is null or (char_length(btrim(model)) between 1 and 80 and model = btrim(model)))
);

create index if not exists asset_plans_status_date_idx
  on public.asset_plans (status, target_date, created_at desc);

create table if not exists public.asset_plan_milestones (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.asset_plans (id) on delete cascade,
  kind text not null,
  label text,
  target_amount numeric(14, 2) not null,
  current_amount numeric(14, 2),
  target_date date,
  reached_at date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint asset_plan_milestones_kind_check
    check (kind = any (array['income', 'net_worth'])),
  constraint asset_plan_milestones_target_check
    check (target_amount >= 0 and target_amount < 100000000000),
  constraint asset_plan_milestones_current_check
    check (current_amount is null or (current_amount >= 0 and current_amount < 100000000000)),
  constraint asset_plan_milestones_label_check
    check (label is null or (char_length(btrim(label)) between 1 and 120 and label = btrim(label)))
);

create index if not exists asset_plan_milestones_plan_idx
  on public.asset_plan_milestones (plan_id, sort_order, created_at);

create table if not exists public.asset_plan_media (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.asset_plans (id) on delete cascade,
  kind text not null,
  storage_path text,
  embed_path text,
  file_name text,
  content_type text,
  byte_size bigint,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint asset_plan_media_kind_check
    check (kind = any (array['image', 'video', 'html'])),
  constraint asset_plan_media_source_check
    check (
      (kind = 'html' and embed_path is not null and storage_path is null)
      or (kind in ('image', 'video') and storage_path is not null and embed_path is null)
    )
);

create index if not exists asset_plan_media_plan_idx
  on public.asset_plan_media (plan_id, sort_order, created_at);

drop trigger if exists asset_plans_updated_at on public.asset_plans;
create trigger asset_plans_updated_at
  before update on public.asset_plans
  for each row execute function public.set_updated_at();

drop trigger if exists asset_plan_milestones_updated_at on public.asset_plan_milestones;
create trigger asset_plan_milestones_updated_at
  before update on public.asset_plan_milestones
  for each row execute function public.set_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'asset-plan-media',
  'asset-plan-media',
  false,
  52428800,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/quicktime',
    'video/webm'
  ]
)
on conflict (id) do nothing;

drop policy if exists asset_plan_media_objects_select on storage.objects;
drop policy if exists asset_plan_media_objects_insert on storage.objects;
drop policy if exists asset_plan_media_objects_delete on storage.objects;

create policy asset_plan_media_objects_select on storage.objects
  for select to authenticated
  using (bucket_id = 'asset-plan-media');

create policy asset_plan_media_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'asset-plan-media'
    and cardinality(storage.foldername(name)) = 1
  );

create policy asset_plan_media_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'asset-plan-media');

revoke all on table public.asset_plans from anon, public;
revoke all on table public.asset_plan_milestones from anon, public;
revoke all on table public.asset_plan_media from anon, public;

grant select, insert, update, delete on table public.asset_plans to authenticated;
grant select, insert, update, delete on table public.asset_plan_milestones to authenticated;
grant select, insert, update, delete on table public.asset_plan_media to authenticated;

alter table public.asset_plans enable row level security;
alter table public.asset_plan_milestones enable row level security;
alter table public.asset_plan_media enable row level security;

drop policy if exists asset_plans_select on public.asset_plans;
drop policy if exists asset_plans_insert on public.asset_plans;
drop policy if exists asset_plans_update on public.asset_plans;
drop policy if exists asset_plans_delete on public.asset_plans;
create policy asset_plans_select on public.asset_plans for select to authenticated using (true);
create policy asset_plans_insert on public.asset_plans for insert to authenticated with check (true);
create policy asset_plans_update on public.asset_plans for update to authenticated using (true) with check (true);
create policy asset_plans_delete on public.asset_plans for delete to authenticated using (true);

drop policy if exists asset_plan_milestones_select on public.asset_plan_milestones;
drop policy if exists asset_plan_milestones_insert on public.asset_plan_milestones;
drop policy if exists asset_plan_milestones_update on public.asset_plan_milestones;
drop policy if exists asset_plan_milestones_delete on public.asset_plan_milestones;
create policy asset_plan_milestones_select on public.asset_plan_milestones for select to authenticated using (true);
create policy asset_plan_milestones_insert on public.asset_plan_milestones for insert to authenticated with check (true);
create policy asset_plan_milestones_update on public.asset_plan_milestones for update to authenticated using (true) with check (true);
create policy asset_plan_milestones_delete on public.asset_plan_milestones for delete to authenticated using (true);

drop policy if exists asset_plan_media_select on public.asset_plan_media;
drop policy if exists asset_plan_media_insert on public.asset_plan_media;
drop policy if exists asset_plan_media_update on public.asset_plan_media;
drop policy if exists asset_plan_media_delete on public.asset_plan_media;
create policy asset_plan_media_select on public.asset_plan_media for select to authenticated using (true);
create policy asset_plan_media_insert on public.asset_plan_media for insert to authenticated with check (true);
create policy asset_plan_media_update on public.asset_plan_media for update to authenticated using (true) with check (true);
create policy asset_plan_media_delete on public.asset_plan_media for delete to authenticated using (true);

insert into public.asset_plans (name, asset_type, make, model, status)
select
  'STARK',
  'vehicle',
  'Flexplorer',
  '146',
  'planned'
where not exists (
  select 1 from public.asset_plans where name = 'STARK' and model = '146'
);

insert into public.asset_plan_media (plan_id, kind, embed_path, file_name, content_type, sort_order)
select p.id, 'html', '/models/stark/viewer.html', 'STARK interactive tour', 'text/html', 0
from public.asset_plans p
where p.name = 'STARK' and p.model = '146'
  and not exists (
    select 1
    from public.asset_plan_media m
    where m.plan_id = p.id and m.kind = 'html' and m.embed_path = '/models/stark/viewer.html'
  );

notify pgrst, 'reload schema';
