# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Keeping these notes up to date

**Always keep the .md files current.** Whenever a change affects something documented here or in `docs/` (tables, columns, Supabase functions, how data is read, deploy steps, versions, features turned on or off), update the matching .md file in the same piece of work, and tell the user what you updated. If a note turns out to be wrong, fix it rather than working around it.

**When to split.** CLAUDE.md should stay short: an overview plus pointers. Suggest a split to the user (don't just do it) when:
- CLAUDE.md goes past about 200 lines, or
- one topic takes up more than about 30 lines, or keeps growing every session, or
- a topic is mostly reference material (SQL, field lists, step-by-step procedures) rather than guidance.

A split moves the detail into its own file under `docs/` and leaves a one- or two-line summary and a link here. Likely next candidates:
- `docs/monthly-job.md`: once the golf.co.nz member-numbers job is built (how it runs, where, what to do when it fails)
- `docs/deploying.md`: if deploy and GitHub account steps grow
- `docs/disabled-features.md`: the auth/login re-enable steps below, if more features get parked
- `docs/database.md` itself: split per table or move the SQL into `supabase/` once it holds several functions

## Project Overview

Kiwi Fairways is a Next.js application (using Pages Router) that provides a searchable directory of New Zealand golf courses. Users can browse courses, filter by region/holes, search by location with distance calculations, and view detailed information including green fees, membership costs, and course statistics.

## Development Commands

```bash
# Development
npm run dev          # Start development server on http://localhost:3000

# Production
npm run build        # Build for production
npm start            # Start production server

# Code Quality
npm run lint         # Run ESLint (currently broken: the eslint.config.mjs FlatCompat setup crashes)
```

## Deploying

Pushing to `main` publishes the live site (kiwifairways.co.nz) via `.github/workflows/deploy.yml`, which builds to the `gh-pages` branch. Only commit or push when the user says so. Pushing requires the **sbuod** GitHub account; this PC's stored Windows credential has twice reverted to another account (403 on push). Fix: remove the github.com entry in Windows Credential Manager and sign in again as sbuod.

## Tech Stack

- **Framework**: Next.js 16.3.6 (Pages Router, static export)
- **React**: 19.0.0
- **UI Libraries**:
  - Mantine 8.2.4 (core components and data tables)
  - Custom CSS for styling
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth with Google OAuth provider
- **Geocoding**: OpenStreetMap Nominatim API

## Architecture

### Data Model

**Full database notes, including a reference copy of the `courses_with_distance` function, are in [docs/database.md](docs/database.md).** Read it before changing anything that touches the database.

Main Supabase tables:
- `course_info`: Core course data (id, name, region, location, website, socials, golfnz_club_id)
- `course_layouts`: Course physical details (holes, par, rating, slope, length)
- `course_stats`: Dated history, one row per club per date (num_members, men, women, junior_men, junior_women, full_membership, unaffiliated_gf, affiliated_gf, notes, date). `num_members` is the stored total of the four member columns
- `course_rankings`: Third-party rankings (filled, but private and hidden from the site; see docs/database.md)

**Important**: The Supabase RPC function `courses_with_distance` calculates distances from a user's location to all courses. It is called from `src/pages/index.js` when `userLocation` is set. It lives in the Supabase dashboard, not in this repo; don't change it unless the user asks.

### Authentication Flow

Authentication is managed via Supabase Auth with a React Context wrapper (`src/components/auth/AuthProvider.jsx`):
- **Secure OAuth Flow**: Users authenticate via Google OAuth, tokens are verified server-side by Supabase
- **Session Management**: Supabase manages sessions with secure httpOnly cookies (no localStorage)
- **User Object Structure**: Supabase provides user object with `id`, `email`, `user_metadata` (includes `full_name`, `avatar_url`)
- **AuthContext provides**: `user`, `login()` (async), `logout()` (async), `loading`, `isAuthenticated`

Access the auth context in any component with `useAuth()` hook. The login page (`src/pages/login.js`) initiates the OAuth flow by calling `login()`, which redirects to Google then back to the app.

**Important**: Google OAuth credentials are configured in Supabase dashboard, not in environment variables.

### Page Structure

- `src/pages/index.js`: Main page - displays filterable course table
- `src/pages/login.js`: Google OAuth login page
- `src/pages/_app.js`: App wrapper with MantineProvider and AuthProvider
- `src/pages/_document.js`: HTML document structure

### Key Components

- **CourseTable** (`src/components/CourseTable.jsx`): Data table with fixed column widths. On small screens the table scrolls horizontally. Handles sorting and distance display.
- **Filters** (`src/components/Filters.jsx`): Search, region, holes, and location filtering
- **LocationSearch** (`src/components/LocationSearch.jsx`): Geocoding for distance calculations; calls OpenStreetMap Nominatim directly from the browser (no API routes: the site is a static export)
- **Header** (`src/components/Header.jsx`): Site branding and navigation

### Environment Variables

Required in `.env.local`:
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Note: Google OAuth credentials (Client ID and Secret) are configured in the Supabase dashboard under Authentication → Providers → Google, not in environment variables.

### Styling

- Global styles in `src/styles/styles.css`
- CourseTable module styles in `src/styles/coursetable.module.css`
- Mantine provides component styling
- Uses CSS custom properties for theming (e.g., `--table-header-hover`)

## Important Implementation Details

### Distance Calculation
When a user selects a location via LocationSearch:
1. Location state is set in `src/pages/index.js`
2. useEffect triggers a re-fetch calling `supabase.rpc('courses_with_distance', {...})`
3. RPC function returns courses with a `distance_km` field
4. CourseTable displays an additional "Distance" column and sorts by distance by default

### Course Stats Handling
- Courses have multiple `course_stats` rows with different dates, and newer rows may leave some fields blank (e.g. monthly rows with member numbers only)
- Each field (`num_members`, `full_membership`, `unaffiliated_gf`, `affiliated_gf`) is taken from the newest row where it is not null; the shown date is the newest row's date
- This rule is applied in two places that must stay in step: client-side in `src/pages/index.js` (no location set) and in the `courses_with_distance` RPC (location set). See [docs/database.md](docs/database.md)

### Rankings (Hidden)

The three ranking columns and their picker group are switched off with `SHOW_RANKINGS = false` in `src/components/CourseTable.jsx` (bump `COLUMNS_STORAGE_KEY` in `src/pages/index.js` when changing it). Hiding columns does not make the data private: that depends on the read policy on `course_rankings`. The "Rankings courtesy of" credit line under the table was deleted; add credits back if rankings are shown publicly again. Top 100's terms ban showing its rankings without written permission. Possible future: show rankings only to the user when logged in.

### Disabled Features (Not Yet Launched)

Auth, login, scoring, and courses-played features are built but disabled for the current deployment. To re-enable:

**1. `src/components/Header.jsx`** — restore the following:
- Imports: `useAuth` from `./auth/AuthProvider`, `UserGreeting` from `./auth/UserGreeting`, `HamburgerMenu` from `./auth/HamburgerMenu`, `useRouter` from `next/router`
- Inside the component: `const { isAuthenticated } = useAuth()`, `const router = useRouter()`, and the `handleLogoClick` function (navigates to `/` if authenticated, `/login` if not)
- On the `<img>`: `onClick={handleLogoClick}` and `style={{ cursor: 'pointer' }}`
- Replace the two placeholder `<div />`s with `<UserGreeting />` (left slot) and `<HamburgerMenu />` (right slot)

**2. Pages that are built but unlinked:** `src/pages/login.js`, `src/pages/activity.js`, `src/pages/my-courses.js`

Round tracking (part of the scoring feature) is described in [docs/round-tracking.md](docs/round-tracking.md).

**3. Auth components** (no changes needed, already complete): `src/components/auth/AuthProvider.jsx`, `src/components/auth/UserGreeting.jsx`, `src/components/auth/HamburgerMenu.jsx`

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
