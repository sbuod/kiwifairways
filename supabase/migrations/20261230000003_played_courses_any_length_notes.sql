-- Notes on a played course can be any length (they had to be 25+ characters)
alter table public.user_played_courses
  drop constraint if exists user_played_courses_hole_description_check;
