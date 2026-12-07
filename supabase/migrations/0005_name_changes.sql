-- אמרתי לכם — track how many display-name changes a player has used.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- Each player gets 2 free renames to settle on a name; after that, renames are
-- gated to once every 30 days. This counter backs that policy. Existing users
-- start at 0 used (so everyone gets their 2 free changes from now). Idempotent.

alter table public.users
  add column if not exists name_changes_used int not null default 0;
