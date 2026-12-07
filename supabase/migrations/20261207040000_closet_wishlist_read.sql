-- The wishlist is shared by both signed-in accounts, like the closet.

revoke all on table public.closet_wishlist from anon;

drop policy if exists closet_wishlist_select on public.closet_wishlist;

create policy closet_wishlist_select on public.closet_wishlist
  for select to authenticated
  using (true);

notify pgrst, 'reload schema';
