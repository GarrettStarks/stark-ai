-- Either account can remove a wishlist item they can see.

drop policy if exists closet_wishlist_delete on public.closet_wishlist;

create policy closet_wishlist_delete on public.closet_wishlist
  for delete to authenticated
  using (not gift_hidden or gift_hidden_by = auth.uid());

notify pgrst, 'reload schema';
