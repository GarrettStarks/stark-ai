-- Several of the same product stay on one item. One is the default.

alter table public.closet_items
  add column quantity integer not null default 1;

alter table public.closet_items
  add constraint closet_items_quantity_check
  check (quantity >= 1);

notify pgrst, 'reload schema';
