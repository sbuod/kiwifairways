# Database (Supabase)

How the Kiwi Fairways data is stored and read. The site reads everything with the public anon key; nothing on the site writes to these tables.

## Tables

| Table | What it holds | Key columns |
|---|---|---|
| `course_info` | One row per club | `id` (text slug, e.g. `queenstown`), `name`, `region`, `location` (PostGIS point), `website`, `facebook`, `instagram`, `email` |
| `course_layouts` | Physical course details; a club can have more than one layout | `course_id`, `name`, `holes`, `par`, `rating`, `slope`, `length` |
| `course_stats` | Dated history of member numbers and prices | `course_id`, `date`, `num_members`, `men`, `women`, `junior_men`, `junior_women`, `full_membership`, `unaffiliated_gf`, `affiliated_gf`, `notes` |
| `course_rankings` | Third-party rankings (top100, nzgolfrankings, agd) | `course_id`, `source`, `rank`, `edition_year`, `source_url`. Created by `supabase/migrations/20260926000000_course_rankings.sql`; currently empty |

Where a club has several layouts, the site uses the one with the lowest `course_layouts.id`.

## How `course_stats` history works

- There is one row per club per date. Rows are never overwritten; new figures are added as a new dated row.
- Not every row has every field filled in. Monthly rows will carry member numbers only and leave the green fees and membership cost blank (`null`).
- **Rule:** for each field (`num_members`, `full_membership`, `unaffiliated_gf`, `affiliated_gf`, `notes`), show the value from the **newest row where that field is not null**. The "Last Updated" date is the newest row's date, whichever fields it has.

Example for one club:

| date | num_members | unaffiliated_gf |
|---|---|---|
| 2026-12-01 | 412 | null |
| 2026-03-01 | 398 | 45 |

Shown on the site: 412 members, $45 green fee, Last Updated 1 Dec 2026.

## The two places that apply the rule

The rule is applied in two places, which must stay in step. If you change one, change the other.

1. **No location set:** `src/pages/index.js` queries `course_info` with nested `course_layouts` and `course_stats`, then picks the latest non-null value per field in the browser. (This path does not select `notes`.)
2. **Location set:** `src/pages/index.js` calls the RPC `courses_with_distance({ user_lat, user_lng })`, which applies the rule in SQL and adds `distance_km`.

## `courses_with_distance` (reference copy)

The live function is defined in the Supabase dashboard (Database → Functions); it is **not** stored in a migration in this repo. Make any changes in Supabase, then update this copy. This copy is the function's body as it stood on 2026-12-28:

```sql
select
    ci.id,
    ci.name,
    ci.region,
    ci.location,
    ci.website,
    ci.facebook,
    ci.instagram,
    ci.email,
    cl.holes,
    cl.par,
    cl.rating,
    cl.slope,
    cl.length,
    cl.name as layout_name,
    cs.affiliated_gf,
    cs.unaffiliated_gf,
    cs.full_membership,
    cs.num_members,
    cs.notes,
    cs.date,
case
  when user_lat is null or user_lng is null then null
  else ROUND(
    (ST_Distance(
      ci.location::geography,
      ST_SetSRID(ST_MakePoint(user_lng, user_lat), 4326)::geography
    ) / 1000)::numeric,
    2
  )
end as distance_km
  from course_info ci
  left join lateral (
    select * from course_layouts cl
    where cl.course_id = ci.id
    order by cl.id asc
    limit 1
  ) cl on true
  left join lateral (
    select
      (array_agg(s.affiliated_gf   order by s.date desc) filter (where s.affiliated_gf   is not null))[1] as affiliated_gf,
      (array_agg(s.unaffiliated_gf order by s.date desc) filter (where s.unaffiliated_gf is not null))[1] as unaffiliated_gf,
      (array_agg(s.full_membership order by s.date desc) filter (where s.full_membership is not null))[1] as full_membership,
      (array_agg(s.num_members     order by s.date desc) filter (where s.num_members     is not null))[1] as num_members,
      (array_agg(s.notes           order by s.date desc) filter (where s.notes           is not null))[1] as notes,
      max(s.date) as date
    from course_stats s
    where s.course_id = ci.id
  ) cs on true
  order by distance_km nulls last
```

## Member breakdown columns

`course_stats` has `men`, `women`, `junior_men` and `junior_women` (whole numbers, 0 or more), added in the Supabase SQL Editor on 2026-12-28 (no migration file is kept in this repo).

- `num_members` remains the stored total and equals men + women + junior_men + junior_women. The existing totals were added up by hand from the same four golf.co.nz figures before being entered, so old and new totals are counted the same way.
- Older rows have only the total; the four columns are null. They could be filled in later from the user's original spreadsheet.
- The site shows only the total for now. If the breakdown is ever shown, it should follow the latest-non-null rule, in both places above.

## Planned: monthly golf.co.nz job (not built yet)

- Each month, add one new `course_stats` row per club with the date, the four member numbers and `num_members` (their sum). Leave `full_membership`, `unaffiliated_gf` and `affiliated_gf` blank (null).
- If a number is blank or 0 on golf.co.nz, store 0.
- If a club can't be read at all (page fails, club not found, layout changed), add **no row** for that club that month, so the site keeps its last good total. List those clubs in a short report at the end of each run.
- Before the first real run, compare a few clubs against their current totals as a sanity check.
