-- Each person's own ranking of the courses they've played.
-- rank_position: 1 = favourite, blank = played but not ranked yet
alter table public.user_played_courses
  add column if not exists rank_position integer check (rank_position > 0);

-- Saves a whole ranking in one go: courses in the list get their place in it,
-- the rest of that person's courses become unranked. Runs with the caller's
-- own permissions, so row level security still applies.
create or replace function public.save_course_ranking(ranked_course_ids text[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.user_played_courses p
  set rank_position = array_position(ranked_course_ids, p.course_id::text)
  where p.user_id = (select auth.uid())
    and p.rank_position is distinct from array_position(ranked_course_ids, p.course_id::text);
$$;

revoke execute on function public.save_course_ranking(text[]) from public, anon;
grant execute on function public.save_course_ranking(text[]) to authenticated;
