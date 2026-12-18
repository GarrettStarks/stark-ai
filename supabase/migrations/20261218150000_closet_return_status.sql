-- Confirmed Received is a state on the return. Archive is only allowed from that state.

alter table public.closet_returns
  add column status text not null default 'open',
  add column archived_at timestamptz;

alter table public.closet_returns
  add constraint closet_returns_status_check
  check (status = any (array['open', 'confirmed']));

alter table public.closet_returns
  add constraint closet_returns_archive_check
  check (archived_at is null or status = 'confirmed');

notify pgrst, 'reload schema';
