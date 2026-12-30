# Database (Supabase)

How the Kiwi Fairways data is stored and read. The site reads everything with the public anon key (which can't read `course_rankings`); nothing on the site writes to these tables.

## Tables

| Table | What it holds | Key columns |
|---|---|---|
| `course_info` | One row per club | `id` (text slug, e.g. `queenstown`), `name`, `region`, `location` (PostGIS point), `website`, `facebook`, `instagram`, `email`, `golfnz_club_id` |
| `course_layouts` | Physical course details; a club can have more than one layout | `course_id`, `name`, `holes`, `par`, `rating`, `slope`, `length` |
| `course_stats` | Dated history of member numbers and prices | `course_id`, `date`, `num_members`, `men`, `women`, `junior_men`, `junior_women`, `full_membership`, `unaffiliated_gf`, `affiliated_gf`, `notes` |
| `course_rankings` | Third-party rankings (top100, nzgolfrankings, agd) | `course_id`, `source`, `rank`, `edition_year`, `source_url`. Created by `supabase/migrations/20260926000000_course_rankings.sql`. **Private** since 2026-12-28; see [Course rankings](#course-rankings-course_rankings) |

Where a club has several layouts, the site uses the one with the lowest `course_layouts.id`.

## What the price fields mean (the user's rules)

- `unaffiliated_gf` / `affiliated_gf`: an **18-hole adult weekday green fee, in high season**, for a visitor who isn't a member of any NZ golf club (unaffiliated) or is a member of another NZ club (affiliated).
- `full_membership`: the **full adult playing membership for a year, not counting any joining fee**.
- Any **joining fee** goes in `notes`, as do prices that don't fit the rules (e.g. seasonal rates, weekend-only, international visitor rates).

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

## golf.co.nz club numbers (`course_info.golfnz_club_id`)

Each course is linked to its golf.co.nz club number (e.g. Akarana = 100), added in the Supabase SQL Editor on 2026-12-28. Matched by name and location, then checked by the user.

- 377 of 378 courses are linked. **Apiti** is left null: no matching club found on golf.co.nz (revisit later).
- Some clubs have two courses, and both courses share the club's number and member figures (by the user's choice): Millbrook Coronet/Remarkables (265), Taupo Centennial/Tauhara (533), Te Arai North/South (590), Royal Wellington Heretaunga/Terrace (480).
- **Pegasus** (Canterbury) has closed but is still on the site and in all tables, by the user's choice (2026-12-28). To review later: delete it or hide it. golf.co.nz still lists 209 members.
- golf.co.nz numbers of 900 and above are associations, societies and academies, not clubs; never match to those.
- Renamed to match golf.co.nz: Northern Wairoa → **Baylys Beach** (club renamed; id still `northern_wairoa`), Chisholm Links → **Chisholm Links (Dunedin)** (it is Dunedin Golf Club, 135).
- **Clinton**'s `location` was wrong (it had Linton Camp's spot in Manawatū, probably a Clinton/Linton mix-up). Fixed on 2026-12-28 to golf.co.nz's pin for 27 Merrie Creek Road, Clinton. If other locations look odd, compare them with golf.co.nz's `Latitude`/`Longitude` from `FindClubs`.

## Emails (`course_info.email`)

Filled on 2026-12-28 from golf.co.nz's club list (`FindClubs`) for 329 of 378 courses, only where the email was blank. Left out: golf.co.nz placeholder addresses (`<name>@golf.co.nz`) and a noreply address. Ngaruawahia's is a Golf Waikato accounts address, not the club's own.

- About 40 are a person's own address (often a volunteer secretary), not a club address. The user chose to keep them.
- The site doesn't display emails yet. The anon key can read every `course_info` column, so they are effectively public anyway. The user is fine with that (decided 2026-12-30), as golf.co.nz already publishes them. **Before showing emails on the site, check with the user about the personal ones.**

## Where golf.co.nz member numbers come from

Public, no login, checked 2026-12-28. golf.co.nz has no robots.txt and its terms page is blank; there is no written permission either way, so collect lightly and stop if they block it or add rules.

- Member counts: `GET https://www.golf.co.nz/api/clubs/GetClubMembersCount?clubId=<golfnz_club_id>`. A small JSON reply (about 1 KB), the same request the club page makes for every visitor. Fields used: `AdultMen` → `men`, `AdultWomen` → `women`, `JuniorMen` → `junior_men`, `JuniorWomen` → `junior_women`, and `TotalMembers` as a cross-check (it should equal the sum of the four). `TotalMen`/`TotalWomen` include juniors; don't use them.
- Don't use `GetClubDetails` for this: it returns 0 for the four breakdown fields and is about 75 KB because it includes the logo.
- Club list: `POST https://www.golf.co.nz/api/clubs/FindClubs` with `pageSize` 500 returns all clubs (426 on 2026-12-28) with `ClubId`, `ClubName`, latitude and longitude. Only needed to link new courses.

## Collecting golf.co.nz member numbers (`scripts/collect-members.mjs`)

Not monthly for now: the user runs it when they want fresh numbers (`node scripts/collect-members.mjs`, options `--limit N` to test on a few clubs, `--out <folder>`; default output is the Desktop). First full run: 2026-12-28, 377 rows added.

- Goes slowly: one club at a time, 3 seconds apart, member counts only. Stops on a 403/429 or after 3 failures in a row; retries a failed club once after 10 seconds.
- Reads with the public anon key only. It writes a CSV and an SQL file (`member_numbers_<date>.csv` / `.sql`); the user checks the CSV, then runs the SQL in the Supabase SQL Editor. The SQL skips any club that already has a row for that date.
- Each run adds one new `course_stats` row per club with the date, the four member numbers and `num_members` (their sum). `full_membership`, `unaffiliated_gf` and `affiliated_gf` are left blank (null).
- If a number is blank or 0 on golf.co.nz, store 0.
- If a club can't be read at all (request fails, club not found, sum doesn't match `TotalMembers`), it adds **no row** for that club, so the site keeps its last good total. Those clubs are listed in a short report at the end.

## Green fees and membership prices (checked 2026-12-28)

Read from each club's own website by Claude (no third-party sites), then reviewed by the user, following the price rules above. The prices were added to each course's **2026-12-28 row** (the member-numbers row) with an `update`, so there is still one row per course per date.

- 218 of 378 courses got at least one new price (Canterbury 37, rest of the South Island 38, North Island 143). Where a price wasn't found it was left null, so the site keeps the older (May 2025) figure.
- `notes` on those rows holds joining fees, levies, the year of the price list, and anything that didn't fit the rules (e.g. 9-hole courses, residents-only rates).
- Not checked: courses with no website, only a Facebook page, or a site that blocked automated visits (all sporty.co.nz pages did). These need checking by hand.
- Wrong website addresses fixed on 2026-12-28: Dannevirke (now `https://www.dannevirkegolf.co.nz`), Porangahau (now `https://www.sporty.co.nz/porangahaugolf`), Westport (now `https://westportgolfclub.nz/`) and Rawhiti (now `https://www.rawhitigolf.co.nz/`); the last two were supplied by the user. Set to null because the old address was dead and no replacement was found: Linton Camp (old domain is now a casino site), Gisborne Park, Hawera, Piopio Aria. Mangakino was already null. golf.co.nz still lists dead addresses for some of these, so don't copy them back from there. Fairlie was fixed to `https://golf.fairlienz.com`. Rotorua is now called Arikikapakapa Golf Rotorua; Tara Iti is now members-only.

## Course rankings (`course_rankings`)

Filled on 2026-12-28 through the Supabase SQL Editor. Hidden from the site (`SHOW_RANKINGS = false`, see CLAUDE.md).

| `source` | List | `edition_year` | Rows |
|---|---|---|---|
| `nzgolfrankings` | NZ Golf Rankings Top 40, 2026-27 | 2026 | 40 |
| `agd` | Australian Golf Digest NZ Top 50, 2025/26 | 2025 | 50 |
| `top100` | Top 100 Golf Courses NZ Top 50, pasted in by the user | 2026 (a guess: the page showed no year) | 50 |

- **Private:** the "Rankings are publicly readable" policy was dropped on 2026-12-28, so the anon key gets no rows. The migration file still creates that policy; don't re-run it as is.
- **Don't simply restore that policy:** it would publish all three lists. Top 100's terms ban automated collection, and ban showing its rankings on another site without written permission. The other two publishers haven't been asked for permission. To show only some lists, limit the policy by `source`.
- If rankings are ever shown publicly, credit the publishers (the credit line was deleted from the site).

Names that were matched to a differently named course:

| Publisher's name | `course_id` |
|---|---|
| Christchurch | `shirley_christchurch` |
| Hamilton | `st_andrews_hamilton` |
| Otago | `balmacewen_otago` |
| Wanganui | `belmont_links_wanganui` |
| Dunedin (Chisholm Links) | `chisholm_links` |
| Kaitaia | `90_mile_beach` |
| Poverty Bay | `awapuni_links` |
| Wairakei | `wairakei_international` (18 holes, not `wairakei_resort`) |
| Royal Wellington | `royal_wellington_heretaunga` (18 holes, not the 9-hole `royal_wellington_terrace`) |

## Who can sign in (`user_profiles`)

An account may use the signed-in features only if it has a row in `user_profiles` (checked in `AuthProvider.jsx`). Everyone else is signed out with a friendly message.

- Columns: `id` (the account's id in `auth.users`), `username`, `display_name`, `is_public`, `created_at`, `updated_at`.
- **Only the owner adds rows, by hand.** `supabase/migrations/20261230000000_profiles_by_invitation.sql` removes the trigger that gave every new sign-up a profile, and the rule that let people add their own. Don't bring either back while sign-in is by invitation.
- People can still view and update their own row. Anyone can view a row with `is_public = true`.
- To let someone in, they sign in once (and are refused), then in the SQL Editor: `insert into user_profiles (id, display_name) select id, raw_user_meta_data->>'full_name' from auth.users where email = '<their email>';` If new sign-ups are turned off in Supabase, turn them on for that first sign-in. To remove someone, delete their row.
- For data only these people should see, use `exists (select 1 from user_profiles where id = (select auth.uid()))` in the policy.

## Played courses (`user_played_courses`)

One row per person per course they've played: `user_id`, `course_id`, `favorite_hole`, `hole_description`, `rank_position`, `created_at`. Added and removed with the tick boxes in the main table; the Played Courses page ranks them and edits the favourite hole and notes; people can only see and change their own (plus anyone can view those of a public profile).

`favorite_hole` and `hole_description` must allow blanks, because the tick boxes save neither (`supabase/migrations/20261230000001_played_courses_optional_notes.sql`). Notes can be any length (`20261230000003_played_courses_any_length_notes.sql`); `favorite_hole` must be 1 to 18.

`rank_position` is the person's own ranking: 1 is their favourite, blank means played but not ranked. The page saves the whole order at once by calling `save_course_ranking(ranked_course_ids)` (`supabase/migrations/20261230000002_course_ranking_position.sql`), which only touches the caller's own rows. Unticking a ranked course can leave a gap (1, 2, 4) until the next save, so use the order, not the numbers themselves.
