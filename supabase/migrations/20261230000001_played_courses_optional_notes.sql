-- The tick boxes in the main table save a played course without a favourite
-- hole or notes
alter table public.user_played_courses
  alter column favorite_hole drop not null,
  alter column hole_description drop not null;
