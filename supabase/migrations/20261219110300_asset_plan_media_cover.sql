-- One cover image per planned purchase, used as the Plan list thumbnail.

alter table public.asset_plan_media
  add column if not exists is_cover boolean not null default false;

create unique index if not exists asset_plan_media_one_cover_idx
  on public.asset_plan_media (plan_id)
  where is_cover;

update public.asset_plan_media as media
set is_cover = true
where media.id in (
  select distinct on (plan_id) id
  from public.asset_plan_media
  order by plan_id, sort_order, created_at
)
and not exists (
  select 1
  from public.asset_plan_media as existing
  where existing.plan_id = media.plan_id
    and existing.is_cover
);

notify pgrst, 'reload schema';
