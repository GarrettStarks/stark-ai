-- A crop frames the photo shown on an item. The stored photo stays the original.

alter table public.closet_items
  add column photo_crop jsonb;

alter table public.closet_items
  add constraint closet_items_photo_crop_check
  check (
    photo_crop is null
    or (
      jsonb_typeof(photo_crop) = 'object'
      and photo_crop ?& array['x', 'y', 'width', 'height']
      and jsonb_typeof(photo_crop->'x') = 'number'
      and jsonb_typeof(photo_crop->'y') = 'number'
      and jsonb_typeof(photo_crop->'width') = 'number'
      and jsonb_typeof(photo_crop->'height') = 'number'
      and (photo_crop->>'x')::numeric >= 0
      and (photo_crop->>'y')::numeric >= 0
      and (photo_crop->>'width')::numeric > 0
      and (photo_crop->>'height')::numeric > 0
      and (photo_crop->>'x')::numeric + (photo_crop->>'width')::numeric <= 1
      and (photo_crop->>'y')::numeric + (photo_crop->>'height')::numeric <= 1
    )
  );

notify pgrst, 'reload schema';
