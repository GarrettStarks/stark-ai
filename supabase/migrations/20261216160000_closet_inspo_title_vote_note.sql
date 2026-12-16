-- Inspo briefs get a short title. Existing briefs use the start of the description.
-- A like or dislike can carry a note about why. Product notes stay separate.

alter table public.closet_inspo
  add column title text;

update public.closet_inspo
set title = btrim(left(regexp_replace(description, '[[:space:]]+', ' ', 'g'), 160))
where title is null;

alter table public.closet_inspo
  alter column title set not null;

alter table public.closet_inspo
  add constraint closet_inspo_title_check
  check (char_length(btrim(title)) between 1 and 160 and title = btrim(title));

alter table public.closet_inspo_products
  add column vote_note text;

alter table public.closet_inspo_products
  add constraint closet_inspo_products_vote_note_check
  check (
    vote_note is null
    or (char_length(btrim(vote_note)) between 1 and 2000 and vote_note = btrim(vote_note))
  );

notify pgrst, 'reload schema';
