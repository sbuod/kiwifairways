-- Get course_tees and course_holes ready for tees from golf.co.nz.
-- See docs/tees.md. Adds no tees, and doesn't touch any other table.
-- All or nothing: if any step fails, nothing changes.
begin;

-- 0. Safety check: stop if there's anything here we don't expect to find
do $$
begin
  if exists (select 1 from public.course_tees) or exists (select 1 from public.course_holes) then
    raise exception 'Stopped, nothing changed: course_tees or course_holes already has rows. Show Claude this message.';
  end if;
  if exists (select 1 from pg_trigger where not tgisinternal
             and tgrelid in ('public.course_tees'::regclass, 'public.course_holes'::regclass)) then
    raise exception 'Stopped, nothing changed: these tables have a trigger. Show Claude this message.';
  end if;
end $$;

-- 1. Remove the old access rules, the old allowed values for status, and any
-- "no duplicates" rules (a tee can now have several rows: one active, the rest history)
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('course_tees', 'course_holes') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
  for r in select conname, conrelid::regclass as tbl from pg_constraint
           where (conrelid = 'public.course_tees'::regclass
                  and (contype = 'u' or (contype = 'c' and pg_get_constraintdef(oid) ilike '%status%')))
              or (conrelid = 'public.course_holes'::regclass and contype = 'u') loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
  for r in select indexrelid::regclass as idx from pg_index
           where indrelid in ('public.course_tees'::regclass, 'public.course_holes'::regclass)
             and indisunique and not indisprimary loop
    execute format('drop index %s', r.idx);
  end loop;
end $$;

-- 2. course_tees: one row per version of a tee
alter table public.course_tees
  drop column added_by_user_id,
  drop column approved_by_user_id,
  drop column approved_at,
  alter column status set default 'active',
  alter column status set not null,
  add constraint course_tees_status_check check (status in ('active', 'inactive')),
  alter column course_id set not null,
  alter column tee_name set not null,
  alter column gender set not null,
  alter column num_holes set not null,
  alter column course_rating set not null,
  alter column slope_rating set not null,
  alter column total_par set not null,
  add column length integer not null,            -- metres
  add column valid_from date not null,           -- when these figures started, as far as we know
  add column last_checked date not null,         -- when they were last confirmed
  add column source text not null default 'golf.co.nz'
    constraint course_tees_source_check check (source in ('golf.co.nz', 'manual')), -- manual = the owner's original figures
  add column golfnz_course_id integer,           -- golf.co.nz's course number
  add column golfnz_marker_id integer;           -- golf.co.nz's tee number

-- Only one active row per tee
create unique index course_tees_one_active
  on public.course_tees (course_id, gender, num_holes, tee_name)
  where status = 'active';

-- 3. course_holes: length and stroke index, one row per hole
alter table public.course_holes
  alter column tee_id set not null,
  alter column hole_number set not null,
  alter column par set not null,
  add column length integer,                     -- metres
  add column stroke_index integer,
  add constraint course_holes_one_per_hole unique (tee_id, hole_number);

-- 4. Access: everyone can read, nobody can change anything through the website
alter table public.course_tees enable row level security;
alter table public.course_holes enable row level security;
create policy "Tees are publicly readable" on public.course_tees for select using (true);
create policy "Holes are publicly readable" on public.course_holes for select using (true);
revoke insert, update, delete, truncate on public.course_tees, public.course_holes from anon, authenticated;

commit;

-- Check: the columns and rules as they now stand
select table_name, 'column' as kind, column_name::text as name,
       data_type || case when is_nullable = 'NO' then ', required' else '' end as detail
from information_schema.columns
where table_schema = 'public' and table_name in ('course_tees', 'course_holes')
union all
select conrelid::regclass::text, 'rule', conname::text, pg_get_constraintdef(oid)
from pg_constraint
where conrelid in ('public.course_tees'::regclass, 'public.course_holes'::regclass)
order by 1, 2, 3;
