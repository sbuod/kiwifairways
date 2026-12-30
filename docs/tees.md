# Tees and course ratings from golf.co.nz

**Status (2026-12-31): loaded and live.** 2,428 active tees, 146 rows of old figures and 43,704 holes, read from golf.co.nz on 2026-12-31. The main table uses the new figures for 376 courses.

Goal: keep par, rating, slope and length up to date from golf.co.nz, store every regular tee, and keep a history so the site can show which courses got harder or easier.

## Decisions

Made by the user:
- golf.co.nz's figures are trusted.
- Store the regular "Saturday" tees, plus the one tee each course's main-table figures come from, even if that is a championship or tournament tee. No temporary, combo, pro-am or similar tees otherwise. Exact rules: [Choosing the tees](#choosing-the-tees).
- Hole-by-hole data (par, length, stroke index) is loaded with the tees (changed 2026-12-30), so people logging a round just pick a course and a tee. 18-hole tees first; golf.co.nz's separate 9-hole ratings can wait until round logging is built.
- Keep a history, to show later which courses changed and how (the site is for golf nerds). It lives in `course_tees` itself, not a separate table: see [Database](#database). The user's own figures in `course_layouts` become the first row for each course's main-table tee where they differ, dated from that course's older `course_stats` row (when they were collected).
- Tees come from golf.co.nz, so users no longer add them.

Agreed as part of the plan:
- The main table shows one set of figures per course, answering "how hard can it play?" (the user's rule, 2026-12-31): the hardest-rated men's 18-hole tee, including championship and tournament tees, and the hardest version where a club lists several. Left out because they aren't the real course: temporary, combo, trial, flood, winter, junior and par 3 layouts, holes out of play, and one nine played twice. Exact rules, including ties: [The main-table tee](#the-main-table-tee).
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

## Choosing the tees

These are the full rules used for the 2026-12-31 load, so the scripts can be rebuilt from this page. Clubs list many special tees: Titirangi has 109 men's 18-hole ones, of which 6 are regular.

Tees are judged mostly by name, using the two lists below. Trim spaces off the name first and ignore capitals. A tee's "first hole" is the `Alias` of the first hole in its list; 10th-start versions begin with 10.

### Regular tees

A tee (men's or women's) is regular, and is loaded, if all of these are true:
- its name matches neither list below
- its name doesn't end in ` C` (a 10th-start version)
- its first hole is exactly `1`. This check is skipped for clubs that list several versions of their course

**List 1, not a regular tee:** temporary and combo layouts, competitions and tournaments, weekday tees, alternates and so on.

```
temp|combo|\bcomp\b|composite|hybrid|rotation|\bout\b|x ?2\b|\bf9\b|pro ?am|junior|waap|\baac\b|amateur|\bopen\b|hickory|\d+[ab]\b|trial|fl(oo)?d\b|alternat|\balt\b|mid ?week|\bmw\b|ambrose|vets|tournament|seniors|nzs[ps]|charles tour|corporate|\bold\b|winter|(mon|tues|wednes|thurs|fri)day|\bwed\b|\bsat\b|classic|professional|champion$|super6|disc\b|futures|par 3|short (5|6|18)\b|championship .+|.+ championship|\bchamp\b
```

A tee called just "Championship" is kept on purpose: it is the regular back tee at Tara Iti and Te Arai.

**List 2, not the real course:** temporary, combo, trial, flood, winter, junior and par 3 layouts, disc golf, holes out of play, and one nine played twice.

```
temp|combo|\bout\b|x ?2\b|\bf9\b|trial|fl(oo)?d\b|junior|rotation|disc\b|par 3|\d+ ?[ab]\b(?<!^white a)|winter|short (5|6)\b
```

### The main-table tee

The main table answers "how hard can it play?", so it can use a tee on list 1, but never one on list 2. For each course:
1. Take the men's 18-hole tees whose name doesn't match list 2 and doesn't end in ` C`, and whose first hole starts with 1 but isn't 10 to 19 (any first hole if the club lists several versions).
2. Pick the highest rating. If tied, the higher slope, then the longer, then the one matching the old figures, then a regular tee.
3. Load that tee even if it isn't regular, along with any tee of the same name whose first hole starts with 1, which picks up the women's equivalent.

Courses whose main-table tee isn't a regular one: Avondale (White Championship), Barley Station (Blue 2), Fairview (Championship Blue), Miramar (Wednesday Black), Royal Auckland and Grange (Black, Nicklaus Design), Takapuna (Blue Tournament), Waipukurau (White Alternate) and Windross Farm (Championship Black).

Harder-rated tees left out on purpose, because they aren't the real course: Pahiatua White Temporary, Amberley White Flood, Wānaka Blue Back x2, Whangamata Blue Back x 2, Greenacres White Back 9 x2, Balclutha White F9 x 2, Inglewood Disc, and Millbrook Remarkables Black Combo 1 and 2.

New special names will turn up. Before each load, look over any new tee names and any course whose main-table tee has changed.

### What gets loaded

For each tee:
- **Figures:** rating is `UsgaNzcr` and slope is the tee's `SlopeRating`. Par and length are the holes added up. `num_holes` is 18.
- **Holes:** numbered 1 to 18 in the order played, with `stroke_index` from `Stroke`.
- **Names:** where a club lists several versions, the version goes in brackets after the tee name. A name repeated within one course and gender would get a number on the end; none did.
- **`valid_from`:** the day golf.co.nz was read, except for a men's tee whose rating, slope, par and length all exactly match the old figures. That tee gets the date of the course's first `course_stats` row, when the user collected them.

The user's old figures become an inactive `manual` row, under the main-table tee's name and dated from the course's first `course_stats` row, only if:
- they differ from the main-table tee, and none of the four is blank
- they don't exactly match another men's tee that was loaded (then it was just a different tee, not a change)
- the course isn't one of the four typing slips: Methven, Omanu, Northland and Piopio Aria

In `course_layouts`, only `par`, `rating`, `slope`, `length` and `name` (the tee's name) are updated, from the main-table tee. `holes` never changes.

### Result

Tees loaded: 2,428 in all (men's and women's), each with 18 holes and within the database's limits. Of 378 courses, 214 match the old figures exactly, 158 change, 4 were blank before, and 2 have no tees on golf.co.nz and keep the old figures (Apiti, Pegasus).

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
- `course_layouts` keeps its shape, so `courses_with_distance` doesn't change. Its `name` column holds which tee the figures come from.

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
2. Read all clubs with `node scripts/collect-tees.mjs` (about an hour). It keeps every tee, special ones included, in `golfnz-tees/tees_<date>.json` next to the project folder, not in this public repo. If it stops, run it again the same day, or with `--out <same file>`, to carry on. Files in that folder:
   - **Keep:** `tees_<date>.json` (what golf.co.nz said) and `our_figures_2026-12-31.json` (the only full copy of the user's old figures).
   - **Useful for the next run:** `compare_tees.py`, `build_load.py`, `picks.json`, `stats_dates.json`. The rules in them are all written [above](#choosing-the-tees).
   - **Safe to delete:** `load/` and `cmp_out.txt`.
3. Done 2026-12-31: comparison reviewed, rules settled.
4. Done 2026-12-31: loaded the files in `golfnz-tees/load/`, in order: import `1_course_tees.csv` into `course_tees`, then `2_course_holes.csv` into `course_holes` (Supabase Table Editor), then run `3_history_and_main_table.sql`. Step 3 changes the live site straight away. The old main-table figures are backed up in `golfnz-tees/our_figures_2026-12-31.json`.
5. Repeat now and then. How often isn't decided; monthly was suggested. The next run needs a script that compares with what's loaded and adds only the changes.
