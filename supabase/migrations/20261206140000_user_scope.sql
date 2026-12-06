-- Separate each person's logs. The first confirmed account to open Stark
-- claims every row that does not yet have an owner.

alter table public.food_logs add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.nutrition_targets add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.supplement_protocols add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.supplement_doses add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.workout_sessions add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.workout_sets add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.body_metrics add column if not exists user_id uuid references auth.users (id) on delete cascade;

create index if not exists food_logs_user_id_idx on public.food_logs (user_id);
create index if not exists nutrition_targets_user_id_idx on public.nutrition_targets (user_id);
create index if not exists supplement_protocols_user_id_idx on public.supplement_protocols (user_id);
create index if not exists supplement_doses_user_id_idx on public.supplement_doses (user_id);
create index if not exists workout_sessions_user_id_idx on public.workout_sessions (user_id);
create index if not exists workout_sets_user_id_idx on public.workout_sets (user_id);
create index if not exists body_metrics_user_id_idx on public.body_metrics (user_id);

create or replace function public.set_row_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  new.user_id := auth.uid();
  return new;
end;
$$;

revoke all on function public.set_row_owner() from public;
grant execute on function public.set_row_owner() to authenticated;

create or replace function public.claim_legacy_records()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  perform pg_advisory_xact_lock(83427501);

  if exists (select 1 from public.food_logs where user_id is not null)
     or exists (select 1 from public.nutrition_targets where user_id is not null)
     or exists (select 1 from public.supplement_protocols where user_id is not null)
     or exists (select 1 from public.supplement_doses where user_id is not null)
     or exists (select 1 from public.workout_sessions where user_id is not null)
     or exists (select 1 from public.workout_sets where user_id is not null)
     or exists (select 1 from public.body_metrics where user_id is not null)
  then
    return;
  end if;

  update public.food_logs set user_id = auth.uid() where user_id is null;
  update public.nutrition_targets set user_id = auth.uid() where user_id is null;
  update public.supplement_protocols set user_id = auth.uid() where user_id is null;
  update public.supplement_doses set user_id = auth.uid() where user_id is null;
  update public.workout_sessions set user_id = auth.uid() where user_id is null;
  update public.workout_sets set user_id = auth.uid() where user_id is null;
  update public.body_metrics set user_id = auth.uid() where user_id is null;
end;
$$;

revoke all on function public.claim_legacy_records() from public;
revoke all on function public.claim_legacy_records() from anon;
grant execute on function public.claim_legacy_records() to authenticated;

do $$
declare
  target text;
begin
  foreach target in array array[
    'food_logs',
    'nutrition_targets',
    'supplement_protocols',
    'supplement_doses',
    'workout_sessions',
    'workout_sets',
    'body_metrics'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', 'set_' || target || '_owner', target);
    execute format(
      'create trigger %I before insert on public.%I for each row execute function public.set_row_owner()',
      'set_' || target || '_owner',
      target
    );
    execute format('alter table public.%I enable row level security', target);
    execute format('drop policy if exists %I on public.%I', target || '_anon_all', target);
    execute format('drop policy if exists %I on public.%I', target || '_select', target);
    execute format('drop policy if exists %I on public.%I', target || '_insert', target);
    execute format('drop policy if exists %I on public.%I', target || '_update', target);
    execute format('drop policy if exists %I on public.%I', target || '_delete', target);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      target || '_select',
      target
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      target || '_insert',
      target
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      target || '_update',
      target
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      target || '_delete',
      target
    );
  end loop;
end;
$$;

-- Give the existing logs to the only confirmed account. A second account starts empty.
do $$
declare
  owner uuid;
begin
  if (select count(*) from auth.users where email_confirmed_at is not null) = 1 then
    select id into owner
    from auth.users
    where email_confirmed_at is not null
    order by created_at
    limit 1;

    update public.food_logs set user_id = owner where user_id is null;
    update public.nutrition_targets set user_id = owner where user_id is null;
    update public.supplement_protocols set user_id = owner where user_id is null;
    update public.supplement_doses set user_id = owner where user_id is null;
    update public.workout_sessions set user_id = owner where user_id is null;
    update public.workout_sets set user_id = owner where user_id is null;
    update public.body_metrics set user_id = owner where user_id is null;
  end if;
end;
$$;
