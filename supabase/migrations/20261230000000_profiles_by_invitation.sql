-- A row in user_profiles is what lets an account use the signed-in features.
-- Only the site owner adds rows, by hand in the SQL Editor (see docs/database.md).

-- Stop giving every new sign-up a profile
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- Stop signed-in people adding their own profile
drop policy if exists "Users can insert own profile" on public.user_profiles;
revoke insert, delete on public.user_profiles from anon, authenticated;
