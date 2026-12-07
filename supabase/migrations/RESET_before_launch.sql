-- אמרתי לכם — PRE-LAUNCH FULL RESET.  ⚠️ IRREVERSIBLE. Read before running.
-- Paste into the Supabase SQL editor and run ONCE, right before launch.
--
-- What it does:
--   • KEEPS every user account (id, email, display name, avatar, banner, ban flag).
--   • KEEPS admin access — that's keyed off the ADMIN_EMAIL env var, so nothing here affects who's an admin.
--   • DELETES all game activity: votes, market trades, task claims, likes.
--   • DELETES all test leagues + memberships + their category picks.
--   • DELETES all existing (test) questions — the new week's pool is seeded after.
--   • RESETS every user's stats: coins → 100, streaks → 0, vote/freeze history cleared,
--     free renames restored.
--
-- After running this, run (in a terminal, from the project root):
--   node scripts/seed-backup-questions.cjs     (evergreen fallback pool)
--   node scripts/seed-week-questions.cjs        (the first week's questions)

begin;

-- 1) Activity logs (children first; FKs would cascade anyway, but be explicit).
delete from public.market_trades;
delete from public.votes;
delete from public.task_claims;
delete from public.question_likes;

-- 2) Leagues + their join/category rows (full wipe — users re-create/join at launch).
delete from public.league_categories;
delete from public.league_members;
delete from public.leagues;

-- 3) All existing test questions (fresh pool gets seeded next).
delete from public.questions;

-- 4) OPTIONAL — clear test-phase feedback for a clean inbox.
--    Delete this line if you want to keep the suggestions collected so far.
delete from public.feedback;

-- 5) Reset every user's game stats (identity + ban status untouched).
update public.users set
  coins                    = 100,
  current_streak           = 0,
  longest_streak           = 0,
  last_vote_date           = null,
  streak_freezes_available = 0,
  last_freeze_grant_date   = null,
  last_results_seen_at     = now(),
  name_changes_used        = 0,
  last_name_change_at      = null;

commit;

-- Sanity check (optional — run after): should show users intact, everything else 0.
-- select
--   (select count(*) from public.users)         as users_kept,
--   (select count(*) from public.leagues)        as leagues,
--   (select count(*) from public.questions)      as questions,
--   (select count(*) from public.votes)          as votes,
--   (select count(*) from public.market_trades)  as trades;
