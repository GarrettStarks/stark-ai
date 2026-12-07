-- A new photo stays in processing until a product search fills it in, or the details are entered by hand.

alter table public.closet_items
  add column lookup_status text,
  add column lookup_started_at timestamptz;

alter table public.closet_items
  add constraint closet_items_lookup_status_check
  check (
    lookup_status is null
    or lookup_status = any (array['processing', 'found', 'not_found', 'manual', 'failed'])
  );

alter table public.closet_items drop constraint closet_items_status_check;

alter table public.closet_items
  add constraint closet_items_status_check
  check (status = any (array['ordered', 'shipped', 'owned', 'returned', 'sold', 'processing']));

notify pgrst, 'reload schema';
