# Player rankings

**Status: personal ranking built 2026-12-30, the rest is planned.** Signed-in users rank the courses they've played, and those lists combine into one national ranking for NZ.

Not to be confused with `course_rankings`, which holds other publishers' lists and is private (see [database.md](database.md#course-rankings-course_rankings)).

## Build order

1. Login: built, by invitation only
2. Tick off played courses: built
3. Drag to rank: built, on the Played Courses page
4. Shareable page: parked by the user on 2026-12-30
5. National ranking, once there's enough overlap between people's lists

Personal lists come first so the feature is useful from day one, before there are many votes. The user's golf society could be the first testers. Other people can't sign in until the invitation-only rule is relaxed (see [database.md](database.md#who-can-sign-in-user_profiles)).

## Ranking your own courses

People drag their courses into order. This was chosen over answering "Did you prefer this or X?" questions: it's more fun, you see the whole list take shape, and it's simpler to build.

- **Played and ranked are separate.** Newly ticked courses land in a "not ranked yet" tray and are dragged into the list when the person is ready. Only ranked courses count towards the national ranking.
- **Phones first.** Each course has a grab handle, so dragging doesn't fight with scrolling. People can also tap the number and type a new position.
- **Don't lose changes.** It saves automatically after each change; there is no Save button.
- **No ties.** Every ranked course has its own position.
- **Unticking a ranked course** on the homepage asks first, then removes it, and the courses below move up one.
- **Reward the save (not built).** For example "You've played 23 NZ courses. Your #1 is ranked 6th nationally", with a share button. The national part has to wait for step 5.

Built with dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`), for everyone with access to sign in. Each person sees only their own list. Database details: [database.md](database.md#played-courses-user_played_courses).

**Before building the shareable page:** a public profile (`is_public`) currently lets anyone read that person's favourite holes and notes as well as their courses. Decide what a shared page shows, and limit the database rule to match.

## National ranking

### Method

Treat each list as head-to-head results, not positions. Ranking A > B > C gives three results: A beat B, A beat C, B beat C. Courses a person hasn't played don't count.

Then find the strength score for each course that best explains everyone's results, like rating sports teams that haven't all played each other. If one person has A > B and another has B > D, A probably rates above D even if nobody has played both. The standard method is **Bradley-Terry**.

Don't average positions: #1 of 3 local courses isn't the same as #1 of 40.

### Keeping it fair

- **Limit heavy users.** 40 ranked courses make 780 head-to-heads; 5 make only 10. Weight each result by 2 ÷ list length, so those lists count as 39 and 4 votes.
- **Small samples.** Start every course with a few imaginary wins and losses against an average course, so one fan can't push an obscure course to #1.
- **Minimum votes.** Only rank a course nationally once about 10 people have ranked it. Until then, show "needs more votes".
- **Regional islands.** If few people have played in both the North and South Islands, comparing the two is shaky. People who have travelled are the most valuable voters.
- **Vote stacking.** Require a verified email, and at least 3 to 5 ranked courses before a list counts.

### Calculation

A nightly job recalculates the scores and saves them for the site to display. A mock-up of the scoring with made-up players was suggested, to see how it behaves before building.
