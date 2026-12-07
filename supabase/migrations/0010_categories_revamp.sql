-- אמרתי לכם — categories revamp: the 5 themed rows from the spec.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- Sport · Economy · News & Politics · Entertainment & Reality · General — 20
-- categories total. This:
--   1. inserts the new categories + refreshes names + (re)activates the 20 targets,
--   2. DEACTIVATES anything else (active=false hides it from the picker but keeps
--      its id/history, so existing leagues & questions are never orphaned).
-- Idempotent. Existing categories keep their (possibly admin-chosen) color — only
-- brand-new rows get the color below (the on-conflict update doesn't touch color).

alter table public.categories add column if not exists active boolean not null default true;
alter table public.categories add column if not exists color text;

insert into public.categories (slug, name_he, active, color) values
  -- ספורט
  ('israeli_football',  'כדורגל ישראלי',     true, '#34D399'),
  ('nba',               'NBA',               true, '#FB923C'),
  ('euroleague',        'יורוליג',           true, '#22D3EE'),
  ('mundial',           'מונדיאל',           true, '#60A5FA'),
  ('champions_league',  'ליגת האלופות',      true, '#6366F1'),
  ('tennis',            'טניס',              true, '#A3E635'),
  -- כלכלה
  ('dollar',            'שקל/דולר',          true, '#FBBF24'),
  ('economy',           'מדדים',             true, '#F472B6'),
  ('us_stocks',         'בורסה אמריקאית',    true, '#2DD4BF'),
  -- חדשות ופוליטיקה
  ('news',              'חדשות',             true, '#F87171'),
  ('geopolitics',       'גיאופוליטיקה',      true, '#FB7185'),
  ('israeli_politics',  'פוליטיקה ישראלית',  true, '#818CF8'),
  ('elections',         'בחירות וסקרים',     true, '#FACC15'),
  -- בידור וריאליטי
  ('big_brother',       'האח הגדול',         true, '#F59E0B'),
  ('movies_series',     'קולנוע וסדרות',     true, '#E879F9'),
  ('tv',                'טלוויזיה',          true, '#F9A8D4'),
  -- כללי
  ('weather',           'מזג אוויר',         true, '#38BDF8'),
  ('lifestyle',         'חיי יומיום',        true, '#A78BFA'),
  ('ai',                'בינה מלאכותית',     true, '#C084FC'),
  ('public_transport',  'תחבורה ציבורית',    true, '#94A3B8')
on conflict (slug) do update
  set name_he = excluded.name_he, active = true;

update public.categories set active = false
  where slug not in (
    'israeli_football','nba','euroleague','mundial','champions_league','tennis',
    'dollar','economy','us_stocks',
    'news','geopolitics','israeli_politics','elections',
    'big_brother','movies_series','tv',
    'weather','lifestyle','ai','public_transport',
    'hot',              -- שאלות חמות (0011)
    'this_or_that','league_questions' -- backup categories (0012); keep active on re-run
  );
