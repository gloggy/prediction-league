-- אמרתי לכם — category edits: rename two, add two.
-- Paste into the Supabase dashboard SQL editor and run it (like 0002 / 0003).
--
-- Self-contained: it first ensures the `color` column exists and backfills it,
-- so it works whether or not 0003 was already run. Renames are UPDATEs that keep
-- each category's id, so existing questions and league links move with the new
-- name (nothing is orphaned or deleted). Safe to re-run (idempotent).

-- 0) Ensure the color column + backfill (no-op if 0003 already ran).
alter table public.categories add column if not exists color text;
update public.categories set color = case ((id - 1) % 9)
  when 0 then '#FB923C' when 1 then '#F472B6' when 2 then '#38BDF8'
  when 3 then '#34D399' when 4 then '#A3E635' when 5 then '#F87171'
  when 6 then '#A78BFA' when 7 then '#60A5FA' else '#FBBF24'
end
where color is null;

-- 1) Rename "ביטחון וגיאופוליטיקה" → "גיאופוליטיקה".
update public.categories set name_he = 'גיאופוליטיקה'
  where name_he = 'ביטחון וגיאופוליטיקה';

-- 2) Rename "כלכלה" → "מדדים" (keeps the id; existing questions follow).
update public.categories set name_he = 'מדדים'
  where name_he = 'כלכלה';

-- 3) Add "יורוליג" (sport) and "פוליטיקה ישראלית" (politics) if not present.
--    Distinct colors so each category stays unique.
insert into public.categories (slug, name_he, active, color) values
  ('euroleague',       'יורוליג',           true, '#22D3EE'),
  ('israeli_politics', 'פוליטיקה ישראלית',  true, '#818CF8')
on conflict (slug) do nothing;
