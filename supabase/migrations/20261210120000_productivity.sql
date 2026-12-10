-- Tasks and projects. A row stays with its owner unless it is shared with another account.
-- Project members can see tasks on that project without a separate task share.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  email text not null default '',
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_check check (char_length(display_name) <= 80),
  constraint profiles_email_check check (char_length(email) <= 320)
);

revoke all on table public.profiles from anon;
alter table public.profiles enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated
  using (true);

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

insert into public.profiles (id, display_name, email)
select
  id,
  left(coalesce(nullif(btrim(raw_user_meta_data->>'display_name'), ''), split_part(coalesce(email, ''), '@', 1), ''), 80),
  left(coalesce(email, ''), 320)
from auth.users
on conflict (id) do update
set display_name = excluded.display_name,
    email = excluded.email,
    updated_at = now();

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_title_check check (char_length(btrim(title)) between 1 and 160 and title = btrim(title))
);

create index projects_owner_user_id_idx on public.projects (owner_user_id);

create table public.project_shares (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create index project_shares_user_id_idx on public.project_shares (user_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  title text not null,
  notes text,
  appear_on date,
  recurrence_freq text,
  recurrence_interval integer not null default 1,
  recurrence_weekdays smallint[] not null default '{}',
  completed_at timestamptz,
  last_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_title_check check (char_length(btrim(title)) between 1 and 280 and title = btrim(title)),
  constraint tasks_notes_check check (notes is null or char_length(notes) <= 4000),
  constraint tasks_recurrence_freq_check check (
    recurrence_freq is null or recurrence_freq = any (array['daily', 'weekly', 'monthly', 'yearly'])
  ),
  constraint tasks_recurrence_interval_check check (recurrence_interval between 1 and 99),
  constraint tasks_weekdays_check check (
    recurrence_weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
    and (
      (recurrence_freq = 'weekly' and cardinality(recurrence_weekdays) between 1 and 7)
      or (recurrence_freq is distinct from 'weekly' and cardinality(recurrence_weekdays) = 0)
    )
  ),
  constraint tasks_recurrence_anchor_check check (recurrence_freq is null or appear_on is not null)
);

create index tasks_owner_user_id_idx on public.tasks (owner_user_id);
create index tasks_project_id_idx on public.tasks (project_id) where project_id is not null;
create index tasks_open_appear_idx on public.tasks (owner_user_id, appear_on) where completed_at is null;

create table public.task_shares (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create index task_shares_user_id_idx on public.task_shares (user_id);

create table public.project_blocks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null,
  position integer not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_blocks_kind_check check (kind = any (array['heading', 'note', 'photos', 'files', 'tasks'])),
  constraint project_blocks_position_check check (position >= 0),
  constraint project_blocks_body_check check (
    (kind = 'heading' and char_length(body) <= 200 and position(E'\n' in body) = 0)
    or (kind = 'note' and char_length(body) <= 20000)
    or (kind = any (array['photos', 'files', 'tasks']) and body = '')
  )
);

create index project_blocks_project_position_idx on public.project_blocks (project_id, position);
create unique index project_blocks_one_tasks_idx on public.project_blocks (project_id) where kind = 'tasks';

create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  block_id uuid not null references public.project_blocks (id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  content_type text not null,
  byte_size integer not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint project_files_path_check check (storage_path = project_id::text || '/' || id::text),
  constraint project_files_name_check check (char_length(btrim(file_name)) between 1 and 180 and file_name = btrim(file_name)),
  constraint project_files_size_check check (byte_size > 0 and byte_size <= 10485760),
  constraint project_files_type_check check (
    content_type = any (array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
  )
);

create index project_files_project_id_idx on public.project_files (project_id);
create index project_files_block_id_idx on public.project_files (block_id);

create or replace function public.keep_row_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'owner cannot change';
  end if;
  return new;
end;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.keep_row_owner() from public;
revoke all on function public.touch_updated_at() from public;

create trigger projects_keep_owner
  before update of owner_user_id on public.projects
  for each row execute function public.keep_row_owner();

create trigger tasks_keep_owner
  before update of owner_user_id on public.tasks
  for each row execute function public.keep_row_owner();

create or replace function public.keep_task_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.project_id is distinct from old.project_id
     and new.project_id is not null
     and not public.project_member(new.project_id) then
    raise exception 'project is not available';
  end if;
  return new;
end;
$$;

revoke all on function public.keep_task_project() from public;

create trigger tasks_keep_project
  before update of project_id on public.tasks
  for each row execute function public.keep_task_project();

create trigger projects_touch
  before update on public.projects
  for each row execute function public.touch_updated_at();

create trigger tasks_touch
  before update on public.tasks
  for each row execute function public.touch_updated_at();

create trigger project_blocks_touch
  before update on public.project_blocks
  for each row execute function public.touch_updated_at();

create or replace function public.project_member(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target is not null and exists (
    select 1
    from public.projects p
    where p.id = target
      and (
        p.owner_user_id = (select auth.uid())
        or exists (
          select 1
          from public.project_shares s
          where s.project_id = p.id
            and s.user_id = (select auth.uid())
        )
      )
  );
$$;

create or replace function public.task_visible(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target is not null and exists (
    select 1
    from public.tasks t
    where t.id = target
      and (
        t.owner_user_id = (select auth.uid())
        or exists (
          select 1
          from public.task_shares s
          where s.task_id = t.id
            and s.user_id = (select auth.uid())
        )
        or (t.project_id is not null and public.project_member(t.project_id))
      )
  );
$$;

create or replace function public.project_file_visible(object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when split_part(object_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.project_member(split_part(object_name, '/', 1)::uuid)
    else false
  end;
$$;

revoke all on function public.project_member(uuid) from public;
revoke all on function public.task_visible(uuid) from public;
revoke all on function public.project_file_visible(text) from public;
grant execute on function public.project_member(uuid) to authenticated;
grant execute on function public.task_visible(uuid) to authenticated;
grant execute on function public.project_file_visible(text) to authenticated;

revoke all on table public.projects from anon;
revoke all on table public.project_shares from anon;
revoke all on table public.tasks from anon;
revoke all on table public.task_shares from anon;
revoke all on table public.project_blocks from anon;
revoke all on table public.project_files from anon;

alter table public.projects enable row level security;
alter table public.project_shares enable row level security;
alter table public.tasks enable row level security;
alter table public.task_shares enable row level security;
alter table public.project_blocks enable row level security;
alter table public.project_files enable row level security;

create policy projects_select on public.projects
  for select to authenticated
  using (
    owner_user_id = (select auth.uid())
    or exists (
      select 1
      from public.project_shares s
      where s.project_id = projects.id
        and s.user_id = (select auth.uid())
    )
  );

create policy projects_insert on public.projects
  for insert to authenticated
  with check (owner_user_id = (select auth.uid()));

create policy projects_update on public.projects
  for update to authenticated
  using (
    owner_user_id = (select auth.uid())
    or exists (
      select 1
      from public.project_shares s
      where s.project_id = projects.id
        and s.user_id = (select auth.uid())
    )
  )
  with check (
    owner_user_id = (select auth.uid())
    or exists (
      select 1
      from public.project_shares s
      where s.project_id = projects.id
        and s.user_id = (select auth.uid())
    )
  );

create policy projects_delete on public.projects
  for delete to authenticated
  using (owner_user_id = (select auth.uid()));

create policy project_shares_select on public.project_shares
  for select to authenticated
  using (public.project_member(project_id));

create policy project_shares_insert on public.project_shares
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.projects p
      where p.id = project_id
        and p.owner_user_id = (select auth.uid())
        and p.owner_user_id <> user_id
    )
  );

create policy project_shares_delete on public.project_shares
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.projects p
      where p.id = project_id
        and p.owner_user_id = (select auth.uid())
    )
  );

create policy tasks_select on public.tasks
  for select to authenticated
  using (
    owner_user_id = (select auth.uid())
    or exists (
      select 1
      from public.task_shares s
      where s.task_id = tasks.id
        and s.user_id = (select auth.uid())
    )
    or (project_id is not null and public.project_member(project_id))
  );

create policy tasks_insert on public.tasks
  for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    and (project_id is null or public.project_member(project_id))
  );

create policy tasks_update on public.tasks
  for update to authenticated
  using (
    owner_user_id = (select auth.uid())
    or exists (
      select 1
      from public.task_shares s
      where s.task_id = tasks.id
        and s.user_id = (select auth.uid())
    )
    or (project_id is not null and public.project_member(project_id))
  )
  with check (
    owner_user_id = (select auth.uid())
    or exists (
      select 1
      from public.task_shares s
      where s.task_id = tasks.id
        and s.user_id = (select auth.uid())
    )
    or (project_id is not null and public.project_member(project_id))
  );

create policy tasks_delete on public.tasks
  for delete to authenticated
  using (public.task_visible(id));

create policy task_shares_select on public.task_shares
  for select to authenticated
  using (public.task_visible(task_id));

create policy task_shares_insert on public.task_shares
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and t.owner_user_id = (select auth.uid())
        and t.owner_user_id <> user_id
    )
  );

create policy task_shares_delete on public.task_shares
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.tasks t
      where t.id = task_id
        and t.owner_user_id = (select auth.uid())
    )
  );

create policy project_blocks_select on public.project_blocks
  for select to authenticated
  using (public.project_member(project_id));

create policy project_blocks_insert on public.project_blocks
  for insert to authenticated
  with check (public.project_member(project_id));

create policy project_blocks_update on public.project_blocks
  for update to authenticated
  using (public.project_member(project_id))
  with check (public.project_member(project_id));

create policy project_blocks_delete on public.project_blocks
  for delete to authenticated
  using (public.project_member(project_id));

create policy project_files_select on public.project_files
  for select to authenticated
  using (public.project_member(project_id));

create policy project_files_insert on public.project_files
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.project_member(project_id)
    and exists (
      select 1
      from public.project_blocks b
      where b.id = block_id
        and b.project_id = project_files.project_id
        and (
          (b.kind = 'photos' and content_type like 'image/%')
          or (
            b.kind = 'files'
            and content_type = any (array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
          )
        )
    )
  );

create policy project_files_delete on public.project_files
  for delete to authenticated
  using (public.project_member(project_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-files',
  'project-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
on conflict (id) do nothing;

create policy project_files_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'project-files'
    and public.project_file_visible(name)
  );

create policy project_files_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'project-files'
    and public.project_file_visible(name)
    and cardinality(storage.foldername(name)) = 1
  );

create policy project_files_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'project-files'
    and public.project_file_visible(name)
  );

notify pgrst, 'reload schema';
