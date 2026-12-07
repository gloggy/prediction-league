-- אמרתי לכם — category "activity level" + backup categories.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- Each category gets an activity level that says how its content behaves:
--   daily    — can produce a question any day (e.g. שקל/דולר, מדדים, מזג אוויר)
--   event    — only when there's an event (a game, episode, decision)
--   seasonal — only during a tournament/season (מונדיאל, ליגת האלופות)
--   backup   — evergreen, always usable; fills a league's day when nothing else
--              has content (see getOpenQuestionsForLeague).
-- Also adds two evergreen backup categories: "זה או זה" and "שאלות ליגה".
-- Idempotent.

alter table public.categories add column if not exists activity text not null default 'daily';

-- Classify the existing set.
update public.categories set activity = 'daily'
  where slug in ('dollar','economy','us_stocks','weather','news');
update public.categories set activity = 'event'
  where slug in ('israeli_football','nba','euroleague','tennis','big_brother','movies_series','tv','geopolitics','israeli_politics','elections');
update public.categories set activity = 'seasonal'
  where slug in ('mundial','champions_league');
update public.categories set activity = 'backup'
  where slug in ('hot','lifestyle','ai','public_transport');

-- New evergreen backup categories.
insert into public.categories (slug, name_he, active, color, activity) values
  ('this_or_that',     'זה או זה',   true, '#14B8A6', 'backup'),
  ('league_questions', 'שאלות ליגה', true, '#84CC16', 'backup')
on conflict (slug) do update
  set name_he = excluded.name_he, active = true, activity = 'backup';
