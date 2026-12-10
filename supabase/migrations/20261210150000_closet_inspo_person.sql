-- Each inspo brief is for one person. Existing briefs stay unset until chosen.

alter table public.closet_inspo
  add column belongs_to text;

alter table public.closet_inspo
  add constraint closet_inspo_belongs_to_check
  check (belongs_to is null or belongs_to = any (array['Garrett', 'Crystal']));

notify pgrst, 'reload schema';
