# Authentication setup

How signing in works on kiwifairways.co.nz, where each setting lives, and how to manage it. Checked 2026-12-30.

**This repository is public.** Never put the Google client secret, a Supabase service role key, passwords or anyone's email address in this file. The client ID, project numbers and Supabase address below are not secret: every visitor's browser sees them.

## In short

- Visitors sign in with Google. No other sign-in method is turned on, including email and password.
- Supabase Auth runs the sign-in and keeps the list of accounts.
- Accounts are by invitation only: signing in with Google isn't enough, the account also needs a row in `user_profiles`.
- Browsing courses never needs an account.

## Where everything lives

| What | Where |
|---|---|
| Google login client | [Google Cloud](https://console.cloud.google.com/apis/credentials?project=559992479917), signed in as the **Kiwi Fairways Google account**, not the owner's personal one |
| Google client ID and secret | Entered in the Supabase dashboard: Authentication → Providers → Google |
| New sign-ups on or off | Supabase dashboard, Authentication settings. Currently **off** |
| Who is invited | `user_profiles` table in Supabase |
| Supabase address and anon key | `.env.local` on this PC, and GitHub Actions secrets for the live site |
| Sign-in code | `src/components/auth/AuthProvider.jsx` |
| Login page | `src/pages/login.js`, styles in `src/styles/login.module.css` |
| Menu with Sign In / Sign Out | `src/components/auth/HamburgerMenu.jsx` |

### Google Cloud details

- Project: Kiwi Fairways, number **559992479917**
- Client: "Kiwi Fairways Web Client" (Web application, created 25 Oct 2025)
- Client ID: `559992479917-cl0ovn74nkv1kpfrteu4glne3g6736k8.apps.googleusercontent.com`
- Authorised redirect URI, needed by the current sign-in: `https://ytafvcupzoyxqucfleiw.supabase.co/auth/v1/callback`

There is a second Google Cloud project, also called Kiwi Fairways (number 871881527254), under the owner's personal account. It holds an old Google Sheets key and has nothing to do with signing in.

If Google Cloud says "You need additional access", it's almost always the wrong Google account. Switch using the picture at the top right.

## What happens when someone signs in

1. They click "Sign in with Google" on `/login`, which calls `login()` in `AuthProvider.jsx`.
2. Supabase sends them to Google to choose an account. The account chooser always shows (`prompt: 'select_account'`).
3. Google sends them back to Supabase, which sends them to the home page.
4. The site looks for their row in `user_profiles`:
   - **Row found:** they're signed in.
   - **No row:** they're signed out and sent to `/login` with the "hasn't been invited yet" message.
   - **Check failed** (e.g. connection trouble): they're treated as signed out and asked to refresh.

While sign-ups are off, a Google account Supabase has never seen is refused at step 3 (`signup_disabled`) and gets the same "hasn't been invited yet" message. If sign-in is cancelled or fails, they see "Sign-in wasn't completed".

The session is kept in the browser's localStorage, so people stay signed in on that device until they sign out.

## What protects the data

The check in step 4 is only the polite front door: it runs in the visitor's browser. Private data must be protected by row level security policies in the database. The policy to use, and the table's columns and rules, are in [database.md](database.md#who-can-sign-in-user_profiles).

## Inviting and removing people

The steps and SQL are in [database.md](database.md#who-can-sign-in-user_profiles). In short: turn sign-ups on, have the person sign in once (they'll be refused), add their row, then turn sign-ups off again. To remove someone, delete their row.

## Using it in code

`useAuth()` works in any component and gives:

| Name | What it is |
|---|---|
| `user` | The signed-in account (`id`, `email`, `user_metadata` with `full_name` and `avatar_url`), or `null` |
| `isAuthenticated` | `true` when someone invited is signed in |
| `loading` | `true` until the session and invitation have been checked. Wait for this before redirecting or showing signed-in content |
| `login()` | Starts Google sign-in (async; throws if it can't start) |
| `logout()` | Signs out (async) |
| `notice` | Message for the login page, or `null` |

Pages for signed-in people (`/my-courses`, `/activity`) send everyone else to `/login`.

## Planned: show our own address on Google's screen

**Not built yet.** Google's account chooser says "to continue to ytafvcupzoyxqucfleiw.supabase.co", because Google sends people back to Supabase.

The plan is to put Google's own sign-in button on `/login` and pass the result to Supabase with `signInWithIdToken`. Google should then show kiwifairways.co.nz. It's free, and accounts and the invitation rule stay the same.

1. **Done 2026-12-30.** In the Google client, add these under Authorised JavaScript origins: `https://kiwifairways.co.nz`, `http://localhost`, `http://localhost:3000`. Leave the redirect URI alone.
2. Change `/login` and `AuthProvider.jsx`.
3. Test a real sign-in locally before publishing.

Alternatives considered: a Supabase custom domain (monthly cost), or leaving it as is. Showing the name "Kiwi Fairways" instead of an address usually also needs Google to verify the app, which requires a privacy policy page and proof of owning the domain.
