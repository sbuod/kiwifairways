# Tees and course ratings from golf.co.nz

**Status (2026-12-31): loaded and live.** 2,428 active tees, 146 rows of old figures and 43,704 holes, read from golf.co.nz on 2026-12-31. The main table uses the new figures for 376 courses.

Goal: keep par, rating, slope and length up to date from golf.co.nz, store every regular tee, and keep a history so the site can show which courses got harder or easier.

## Decisions

Made by the user:
- golf.co.nz's figures are trusted.
- Regular "Saturday" tees only: no temporary, combo, pro-am or similar tees.
- Hole-by-hole data (par, length, stroke index) is loaded with the tees (changed 2026-12-30), so people logging a round just pick a course and a tee. 18-hole tees first; golf.co.nz's separate 9-hole ratings can wait until round logging is built.
- Keep a history, to show later which courses changed and how (the site is for golf nerds). It lives in `course_tees` itself, not a separate table: see [Database](#database). The user's own figures in `course_layouts` become the first row for each course's headline tee, dated from that course's older `course_stats` row (when they were collected).
- Tees come from golf.co.nz, so users no longer add them.

Agreed as part of the plan:
- The main table shows one set of figures per course, answering "how hard can it play?" (the user's rule, 2026-12-31): the hardest-rated men's 18-hole tee, including championship and tournament tees, and the hardest version where a club lists several. Left out because they aren't the real course: temporary, combo, trial, flood, winter, junior and par 3 layouts, holes out of play, and one nine played twice. On a tie, use the tee matching the old figures.
- `course_layouts.holes` is the real number of holes on the ground and stays the user's figure. Only par, rating, slope and length are updated. 9-hole courses are rated as 18 (two loops) on golf.co.nz, the same as the user's figures.
- Women's tees are saved too; they have their own ratings.
- Nothing on the site changes until the user has checked a comparison of old and new figures.

## Where the data comes from

Public, no login. These are the lookups the hidden "course info" section of golf.co.nz club pages uses. Collect lightly, as for [member numbers](database.md#where-golfconz-member-numbers-come-from): one at a time, 3 seconds apart, and stop if they block it.

All start with `https://www.golf.co.nz/api/clubs/`:

| Lookup | Gives |
|---|---|
| `getCourses?clubId=<golfnz_club_id>` | The club's courses: `CourseId`, `Name` |
| `getMarkers?courseId=<CourseId>&gender=M&isNineHoles=false&memberUid=` | Every tee with its holes. `gender` is `M` or `W` |
| `GetHoles?clubId=<golfnz_club_id>` | Which gender and 9/18-hole choices exist. Not needed so far: all 10 test clubs had all four |

For each tee in `getMarkers`:

| Field | Meaning |
|---|---|
| `DisplayMarkerName` | Tee name, e.g. `Blue` |
| `UsgaNzcr` | Course rating |
| `SlopeRating` | Slope (use the tee's, not the 0 inside each hole) |
| `Holes[].Par`, `Holes[].DistanceMetres` | Add up for total par and length |
| `Holes[].Stroke`, `Holes[].Alias` | Stroke index, and the hole's number on the card |
| `MarkerId` | golf.co.nz's tee number |

About 3 lookups per club, so roughly an hour for them all.

## Choosing the regular tees

Clubs list many special tees: Titirangi has 109 men's 18-hole ones. Keep a tee only if:
- its first hole's `Alias` is exactly `1` (drops 10th-start versions), and
- its name doesn't end in ` C` (also a 10th-start version), and
- its name doesn't match: temp, combo, comp, rotation, out, x2, pro am, junior, waap, aac, nz amateur, championship, open, hickory, a number followed by A (e.g. `11A`), or `5B` (Titirangi's temporary layout).

The full read showed this list is too short, and wrong in one place: at Tara Iti and Te Arai, a tee called just "Championship" is the regular back tee, so keep it. More special names to leave out include composite, alternate, trial, flood, midweek, weekday names, tournament, corporate, ambrose and "Short 18". The rules in use are in `golfnz-tees/compare_tees.py` and `build_load.py` (outside this repo).

Tees loaded: the regular ones plus each course's headline tee, 2,428 in all (men's and women's), each with 18 holes and within the database's limits. Of 378 courses, 214 match the old figures exactly, 158 change, 4 were blank before, and 2 have no tees on golf.co.nz and keep the old figures (Apiti, Pegasus).

The filter matters for the main table too: Wānaka's "Blue Back x2" is rated higher than its real Blue tee.

## Test results (10 clubs, 12 courses)

Rating / slope / par / metres:

| Course | Ours | golf.co.nz |
|---|---|---|
| Akarana | 70.4 / 124 / 70 / 5,659 | 69.3 / 121 / 69 / 5,500 |
| Cape Kidnappers | 75.6 / 143 / 71 / 6,568 | 75.9 / 138 / 71 / 6,568 |
| Russley | 73.8 / 126 / 72 / 6,484 | 74.1 / 125 / 72 / 6,484 |
| Hawkestone | 66.3 / 104 / 70 / 5,132 | 67.2 / 106 / 70 / 5,132 |
| Lincoln, Tai Tapu, Titirangi, Wānaka | | Same as ours |
| Millbrook Coronet | blank | 74.2 / 134 / 72 / 6,342 |
| Millbrook Remarkables | blank | 74.0 / 131 / 71 / 6,257 |
| Royal Wellington Heretaunga | blank | 75.2 / 138 / 72 / 6,574 |
| Royal Wellington Terrace | blank | 70.0 / 118 / 70 / 5,702 |

## Clubs with more than one course

golf.co.nz's courses have to be matched to ours by hand. Some of theirs are old and have no tees; skip those.

| Our course | golf.co.nz `CourseId` |
|---|---|
| Millbrook Coronet | 2722 (Millbrook-Coronet 18) |
| Millbrook Remarkables | 1470 (Millbrook-Remarkables18) |
| Royal Wellington Heretaunga | 1480 (Wellington-Heretaunga) |
| Royal Wellington Terrace | 1482 (Wellington-Terrace; not 1479 or 1481, which are combinations) |
| Taupo Centennial | 1055 |
| Taupo Tauhara | 1324 |
| Te Arai North | 3495 |
| Te Arai South | 2707 |

Some single-course clubs list several versions of their course: Royal Auckland and Grange, Cheviot, Maungakiekie, North Shore, Taieri Lakes, Takapau, Waipawa, Pauanui, Whangamata and Barley Station. All versions are loaded, with the version in the tee name, e.g. `Black (Nicklaus Design)`. The main table uses the hardest.

## Database

Script: `supabase/migrations/20261230000004_course_tees_from_golfnz.sql`. Run by the user on 2026-12-31, after clearing out two old test tees. One table, `course_tees`, holds both today's tees and their history (the user's design, 2026-12-30). When a tee's figures change, its row becomes inactive and a new active row is added:

| id | Tee | Rating | Slope | Length | status | from |
|---|---|---|---|---|---|---|
| 1 | Akarana Blue | 70.4 | 124 | 5,659 | inactive | when the user collected it |
| 2 | Akarana Blue | 69.3 | 121 | 5,500 | active | Dec 2026 |

What the script changed in `course_tees`:
- **Keep:** `id`, `course_id`, `tee_name`, `gender` (`Men` / `Women`), `num_holes`, `course_rating`, `slope_rating`, `total_par`, `created_at`.
- **Change:** `status` becomes `active` / `inactive` (was `pending` / `approved`).
- **Remove:** `added_by_user_id`, `approved_by_user_id`, `approved_at`. Users no longer add tees.
- **Add:** `length` (metres), `valid_from` (when the figures started), `last_checked`, `source` (`golf.co.nz`, or `manual` for the user's original figures), and `golfnz_course_id` and `golfnz_marker_id` for reference.

`course_holes` keeps `tee_id`, `hole_number` and `par`, and gains `length` and `stroke_index`. Expect roughly 50,000 rows, so load them with CSV imports, not the SQL Editor.

Also:
- Everyone can read all rows, active and inactive. Nobody can add or change tees or holes through the website: the old rules that let users do so go, which also closes a gap that let someone approve their own tee.
- The "add tee markers" form is gone from `/activity`, and the tee picker there offers active tees only.
- Older limits still apply: rating 50 to 90, slope 55 to 155, total par 27 to 90, hole par 3 to 5. golf.co.nz figures outside these (very short courses, par 6 holes) would be refused, so check for them before loading.
- `course_layouts` keeps its shape, so `courses_with_distance` doesn't change. Its `name` column (blank today) can hold which tee the figures come from.

Rules:
- Only one active row per course, tee name, gender and number of holes. Have the database enforce it.
- Never delete a row or change its figures: add a new one. A change to any hole's par, length or stroke index counts too. Only `status` and the last-checked date change.
- If golf.co.nz drops a tee, its row becomes inactive with no replacement.
- A round links to the `id` of the row that was active that day, so its figures stay right without being copied into the round.
- To find every round off one tee, match on course, tee name, gender and number of holes, not `id`.
- Hole details (`course_holes`) belong to one row, so each version of a tee has its own.

Known weak spots:
- A renamed tee looks like one ending and another starting. Fix by hand.
- Small corrections on golf.co.nz add rows too, so trends should ignore tiny differences and `manual` rows need care: a difference from the user's figures may be an old typing slip or a different tee rather than a real change. Four clear slips in length have no `manual` row: Methven, Omanu, Northland and Piopio Aria.
- Anything listing tees must filter to active ones.

## Steps

1. Done 2026-12-31: database script run, tee form removed.
2. Read all clubs with `node scripts/collect-tees.mjs` (about an hour). It keeps every tee, special ones included, in `golfnz-tees/tees_<date>.json` next to the project folder, not in this public repo. If it stops, run it again the same day, or with `--out <same file>`, to carry on. Keep these files: they are the backup.
3. Done 2026-12-31: comparison reviewed, rules settled.
4. Done 2026-12-31: loaded the files in `golfnz-tees/load/`, in order: import `1_course_tees.csv` into `course_tees`, then `2_course_holes.csv` into `course_holes` (Supabase Table Editor), then run `3_history_and_main_table.sql`. Step 3 changes the live site straight away. The old main-table figures are backed up in `golfnz-tees/our_figures_2026-12-31.json`.
5. Repeat now and then. How often isn't decided; monthly was suggested. The next run needs a script that compares with what's loaded and adds only the changes.
