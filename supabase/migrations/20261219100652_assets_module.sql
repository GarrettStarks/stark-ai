-- Assets module: purchase/value fields, mileage and value history, household RLS,
-- and Finance source support so estimated market values can sync like Closet.

alter table public.assets
  add column if not exists purchase_date date,
  add column if not exists purchase_price numeric(14, 2),
  add column if not exists estimated_market_value numeric(14, 2),
  add column if not exists value_estimated_at date,
  add column if not exists address text,
  add column if not exists finance_account_id uuid references public.finance_accounts (id) on delete set null;

alter table public.assets
  drop constraint if exists assets_purchase_price_check,
  drop constraint if exists assets_estimated_market_value_check,
  drop constraint if exists assets_address_check;

alter table public.assets
  add constraint assets_purchase_price_check
    check (purchase_price is null or (purchase_price >= 0 and purchase_price < 100000000000)),
  add constraint assets_estimated_market_value_check
    check (estimated_market_value is null or (estimated_market_value >= 0 and estimated_market_value < 100000000000)),
  add constraint assets_address_check
    check (address is null or (char_length(btrim(address)) between 1 and 200 and address = btrim(address)));

create table if not exists public.asset_mileage_logs (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets (id) on delete cascade,
  recorded_on date not null default (timezone('America/Chicago', now()))::date,
  mileage_or_hours numeric(12, 1) not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint asset_mileage_logs_mileage_check check (mileage_or_hours >= 0)
);

create index if not exists asset_mileage_logs_asset_day_idx
  on public.asset_mileage_logs (asset_id, recorded_on desc, created_at desc);

create table if not exists public.asset_value_logs (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets (id) on delete cascade,
  logged_on date not null default (timezone('America/Chicago', now()))::date,
  estimated_market_value numeric(14, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint asset_value_logs_value_check
    check (estimated_market_value >= 0 and estimated_market_value < 100000000000),
  constraint asset_value_logs_unique unique (asset_id, logged_on)
);

create index if not exists asset_value_logs_asset_day_idx
  on public.asset_value_logs (asset_id, logged_on desc);

drop trigger if exists asset_mileage_logs_updated_at on public.asset_mileage_logs;
create trigger asset_mileage_logs_updated_at
  before update on public.asset_mileage_logs
  for each row execute function public.set_updated_at();

drop trigger if exists asset_value_logs_updated_at on public.asset_value_logs;
create trigger asset_value_logs_updated_at
  before update on public.asset_value_logs
  for each row execute function public.set_updated_at();

alter table public.finance_accounts
  drop constraint if exists finance_accounts_source_check,
  drop constraint if exists finance_accounts_source_key_check;

alter table public.finance_accounts
  add constraint finance_accounts_source_check
    check (source = any (array['manual', 'closet', 'assets'])),
  add constraint finance_accounts_source_key_check
    check (
      (source = 'manual' and source_key is null)
      or (source = 'closet' and source_key = 'closet')
      or (source = 'assets' and source_key is not null and char_length(source_key) between 1 and 80)
    );

-- Seed current mileage and known Finance estimates without inventing purchase prices.
insert into public.asset_mileage_logs (asset_id, recorded_on, mileage_or_hours, notes)
select a.id, a.mileage_recorded_at, a.current_mileage_or_hours, 'Imported from current reading'
from public.assets a
where a.current_mileage_or_hours is not null
  and a.mileage_recorded_at is not null
  and not exists (
    select 1
    from public.asset_mileage_logs l
    where l.asset_id = a.id
      and l.recorded_on = a.mileage_recorded_at
      and l.mileage_or_hours = a.current_mileage_or_hours
  );

insert into public.assets (
  name,
  asset_type,
  address,
  notes,
  estimated_market_value,
  value_estimated_at,
  active
)
select
  '2908 Epperly',
  'home',
  '2908 Epperly',
  'Seeded from Finance. Current Finance value is labeled net equity.',
  425000.00,
  (timezone('America/Chicago', now()))::date,
  true
where not exists (
  select 1 from public.assets where asset_type = 'home' and name = '2908 Epperly'
);

update public.assets
set
  estimated_market_value = 66000.00,
  value_estimated_at = (timezone('America/Chicago', now()))::date
where id = '0a05bef3-5f00-4aac-96d9-ce7865c6e1d8'
  and estimated_market_value is null;

update public.assets
set
  estimated_market_value = 82000.00,
  value_estimated_at = (timezone('America/Chicago', now()))::date
where id = '10a5a491-e360-4b81-a650-d4f5d2f3c342'
  and estimated_market_value is null;

insert into public.asset_value_logs (asset_id, logged_on, estimated_market_value)
select a.id, coalesce(a.value_estimated_at, (timezone('America/Chicago', now()))::date), a.estimated_market_value
from public.assets a
where a.estimated_market_value is not null
on conflict (asset_id, logged_on) do update
set estimated_market_value = excluded.estimated_market_value;

-- Convert matching Finance rows so net worth is not double-counted.
update public.finance_accounts
set
  source = 'assets',
  source_key = '0a05bef3-5f00-4aac-96d9-ce7865c6e1d8',
  name = 'Garrett truck',
  category = 'vehicles',
  subtitle = 'Synced from Assets',
  current_value = 66000.00
where id = 'a1cb5a93-c23a-4135-aba3-8349bd97df72'
  and source = 'manual';

update public.finance_accounts
set
  source = 'assets',
  source_key = '10a5a491-e360-4b81-a650-d4f5d2f3c342',
  name = 'Momentum RV',
  category = 'vehicles',
  subtitle = 'Synced from Assets',
  current_value = 82000.00
where id = '9f6a5bb7-52dc-4861-a160-ba53bc430f5a'
  and source = 'manual';

update public.finance_accounts fa
set
  source = 'assets',
  source_key = a.id::text,
  name = a.name,
  category = 'real_estate',
  subtitle = 'Synced from Assets',
  current_value = coalesce(a.estimated_market_value, fa.current_value)
from public.assets a
where fa.id = 'a2c43d88-921d-4141-b7e9-91a496e6e943'
  and fa.source = 'manual'
  and a.asset_type = 'home'
  and a.name = '2908 Epperly';

update public.assets a
set finance_account_id = fa.id
from public.finance_accounts fa
where fa.source = 'assets'
  and fa.source_key = a.id::text
  and a.finance_account_id is null;

-- Household-shared access for signed-in users. Anon stays locked out.
revoke all on table public.assets from anon, public;
revoke all on table public.maintenance_records from anon, public;
revoke all on table public.maintenance_tasks from anon, public;
revoke all on table public.asset_wishlist from anon, public;
revoke all on table public.asset_mileage_logs from anon, public;
revoke all on table public.asset_value_logs from anon, public;

grant select, insert, update, delete on table public.assets to authenticated;
grant select, insert, update, delete on table public.maintenance_records to authenticated;
grant select, insert, update, delete on table public.maintenance_tasks to authenticated;
grant select, insert, update, delete on table public.asset_wishlist to authenticated;
grant select, insert, update, delete on table public.asset_mileage_logs to authenticated;
grant select, insert, update, delete on table public.asset_value_logs to authenticated;

alter table public.assets enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.maintenance_tasks enable row level security;
alter table public.asset_wishlist enable row level security;
alter table public.asset_mileage_logs enable row level security;
alter table public.asset_value_logs enable row level security;

drop policy if exists assets_select on public.assets;
drop policy if exists assets_insert on public.assets;
drop policy if exists assets_update on public.assets;
drop policy if exists assets_delete on public.assets;
create policy assets_select on public.assets for select to authenticated using (true);
create policy assets_insert on public.assets for insert to authenticated with check (true);
create policy assets_update on public.assets for update to authenticated using (true) with check (true);
create policy assets_delete on public.assets for delete to authenticated using (true);

drop policy if exists maintenance_records_select on public.maintenance_records;
drop policy if exists maintenance_records_insert on public.maintenance_records;
drop policy if exists maintenance_records_update on public.maintenance_records;
drop policy if exists maintenance_records_delete on public.maintenance_records;
create policy maintenance_records_select on public.maintenance_records for select to authenticated using (true);
create policy maintenance_records_insert on public.maintenance_records for insert to authenticated with check (true);
create policy maintenance_records_update on public.maintenance_records for update to authenticated using (true) with check (true);
create policy maintenance_records_delete on public.maintenance_records for delete to authenticated using (true);

drop policy if exists maintenance_tasks_select on public.maintenance_tasks;
drop policy if exists maintenance_tasks_insert on public.maintenance_tasks;
drop policy if exists maintenance_tasks_update on public.maintenance_tasks;
drop policy if exists maintenance_tasks_delete on public.maintenance_tasks;
create policy maintenance_tasks_select on public.maintenance_tasks for select to authenticated using (true);
create policy maintenance_tasks_insert on public.maintenance_tasks for insert to authenticated with check (true);
create policy maintenance_tasks_update on public.maintenance_tasks for update to authenticated using (true) with check (true);
create policy maintenance_tasks_delete on public.maintenance_tasks for delete to authenticated using (true);

drop policy if exists asset_wishlist_select on public.asset_wishlist;
drop policy if exists asset_wishlist_insert on public.asset_wishlist;
drop policy if exists asset_wishlist_update on public.asset_wishlist;
drop policy if exists asset_wishlist_delete on public.asset_wishlist;
create policy asset_wishlist_select on public.asset_wishlist for select to authenticated using (true);
create policy asset_wishlist_insert on public.asset_wishlist for insert to authenticated with check (true);
create policy asset_wishlist_update on public.asset_wishlist for update to authenticated using (true) with check (true);
create policy asset_wishlist_delete on public.asset_wishlist for delete to authenticated using (true);

drop policy if exists asset_mileage_logs_select on public.asset_mileage_logs;
drop policy if exists asset_mileage_logs_insert on public.asset_mileage_logs;
drop policy if exists asset_mileage_logs_update on public.asset_mileage_logs;
drop policy if exists asset_mileage_logs_delete on public.asset_mileage_logs;
create policy asset_mileage_logs_select on public.asset_mileage_logs for select to authenticated using (true);
create policy asset_mileage_logs_insert on public.asset_mileage_logs for insert to authenticated with check (true);
create policy asset_mileage_logs_update on public.asset_mileage_logs for update to authenticated using (true) with check (true);
create policy asset_mileage_logs_delete on public.asset_mileage_logs for delete to authenticated using (true);

drop policy if exists asset_value_logs_select on public.asset_value_logs;
drop policy if exists asset_value_logs_insert on public.asset_value_logs;
drop policy if exists asset_value_logs_update on public.asset_value_logs;
drop policy if exists asset_value_logs_delete on public.asset_value_logs;
create policy asset_value_logs_select on public.asset_value_logs for select to authenticated using (true);
create policy asset_value_logs_insert on public.asset_value_logs for insert to authenticated with check (true);
create policy asset_value_logs_update on public.asset_value_logs for update to authenticated using (true) with check (true);
create policy asset_value_logs_delete on public.asset_value_logs for delete to authenticated using (true);

notify pgrst, 'reload schema';
