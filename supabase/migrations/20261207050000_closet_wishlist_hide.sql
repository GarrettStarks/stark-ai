-- A hidden wishlist item stays visible only to the person who hid it.

alter table public.closet_wishlist
  add column gift_hidden boolean not null default false,
  add column gift_hidden_by uuid references auth.users (id) on delete set null;

alter table public.closet_wishlist
  add constraint closet_wishlist_gift_hidden_by_check
  check (
    (not gift_hidden and gift_hidden_by is null)
    or (gift_hidden and gift_hidden_by is not null)
  );

revoke update on table public.closet_wishlist from authenticated;
grant update (gift_hidden, gift_hidden_by) on table public.closet_wishlist to authenticated;

drop policy if exists closet_wishlist_select on public.closet_wishlist;
drop policy if exists closet_wishlist_update on public.closet_wishlist;

create policy closet_wishlist_select on public.closet_wishlist
  for select to authenticated
  using (not gift_hidden or gift_hidden_by = auth.uid());

create policy closet_wishlist_update on public.closet_wishlist
  for update to authenticated
  using (not gift_hidden or gift_hidden_by = auth.uid())
  with check (
    (not gift_hidden and gift_hidden_by is null)
    or (gift_hidden and gift_hidden_by = auth.uid())
  );

notify pgrst, 'reload schema';
