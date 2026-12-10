-- Manual finance accounts (assets / liabilities) plus a daily value log for history charts.

create table public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  category text not null,
  name text not null,
  subtitle text,
  current_value numeric(14, 2) not null default 0,
  currency text not null default 'USD',
  source text not null default 'manual',
  source_key text,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_accounts_kind_check check (kind = any (array['asset', 'liability'])),
  constraint finance_accounts_category_check check (char_length(btrim(category)) between 1 and 40 and category = btrim(category)),
  constraint finance_accounts_name_check check (char_length(btrim(name)) between 1 and 120 and name = btrim(name)),
  constraint finance_accounts_subtitle_check check (subtitle is null or (char_length(btrim(subtitle)) between 1 and 200 and subtitle = btrim(subtitle))),
  constraint finance_accounts_value_check check (current_value >= 0 and current_value < 100000000000),
  constraint finance_accounts_currency_check check (char_length(currency) between 3 and 8),
  constraint finance_accounts_source_check check (source = any (array['manual', 'closet'])),
  constraint finance_accounts_source_key_check check (
    (source = 'manual' and source_key is null)
    or (source = 'closet' and source_key = 'closet')
  ),
  constraint finance_accounts_sort_check check (sort_order between -10000 and 10000)
);

create unique index finance_accounts_user_source_key_uidx
  on public.finance_accounts (user_id, source_key)
  where source_key is not null;

create index finance_accounts_user_kind_idx
  on public.finance_accounts (user_id, kind)
  where archived_at is null;

create table public.finance_account_values (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null references public.finance_accounts (id) on delete cascade,
  logged_on date not null,
  value numeric(14, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_account_values_value_check check (value >= 0 and value < 100000000000),
  constraint finance_account_values_unique unique (account_id, logged_on)
);

create index finance_account_values_user_day_idx
  on public.finance_account_values (user_id, logged_on);

create index finance_account_values_account_day_idx
  on public.finance_account_values (account_id, logged_on desc);

create trigger finance_accounts_touch
  before update on public.finance_accounts
  for each row execute function public.touch_updated_at();

create trigger finance_account_values_touch
  before update on public.finance_account_values
  for each row execute function public.touch_updated_at();

create or replace function public.finance_keep_user()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'user cannot change';
  end if;
  return new;
end;
$$;

revoke all on function public.finance_keep_user() from public;

create trigger finance_accounts_keep_user
  before update of user_id on public.finance_accounts
  for each row execute function public.finance_keep_user();

create trigger finance_account_values_keep_user
  before update of user_id on public.finance_account_values
  for each row execute function public.finance_keep_user();

revoke all on table public.finance_accounts from anon, public;
revoke all on table public.finance_account_values from anon, public;
grant select, insert, update, delete on table public.finance_accounts to authenticated;
grant select, insert, update, delete on table public.finance_account_values to authenticated;

alter table public.finance_accounts enable row level security;
alter table public.finance_account_values enable row level security;

create policy finance_accounts_select on public.finance_accounts
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy finance_accounts_insert on public.finance_accounts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy finance_accounts_update on public.finance_accounts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy finance_accounts_delete on public.finance_accounts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy finance_account_values_select on public.finance_account_values
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy finance_account_values_insert on public.finance_account_values
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.finance_accounts a
      where a.id = account_id
        and a.user_id = (select auth.uid())
    )
  );

create policy finance_account_values_update on public.finance_account_values
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.finance_accounts a
      where a.id = account_id
        and a.user_id = (select auth.uid())
    )
  );

create policy finance_account_values_delete on public.finance_account_values
  for delete to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
