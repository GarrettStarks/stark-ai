-- Inserts return the new row. Visibility has to be decided from that row,
-- not from a lookup that cannot see the insert yet.

drop policy if exists projects_select on public.projects;
drop policy if exists projects_update on public.projects;
drop policy if exists tasks_select on public.tasks;
drop policy if exists tasks_update on public.tasks;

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

notify pgrst, 'reload schema';
