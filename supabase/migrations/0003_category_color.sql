-- אמרתי לכם — per-category accent color.
-- Paste into the Supabase dashboard SQL editor and run it (like 0002_coins.sql).
--
-- Adds a stored `color` to each category so the admin can pick it on creation
-- and every category has a stable, unique accent. Existing rows are backfilled
-- from the same by-id palette the app already showed, so nothing changes
-- visually — the colors are just persisted now.

alter table public.categories add column if not exists color text;

-- Backfill any category without a color, cycling the launch palette by id.
update public.categories
set color = case ((id - 1) % 9)
  when 0 then '#FB923C' -- orange
  when 1 then '#F472B6' -- pink
  when 2 then '#38BDF8' -- sky
  when 3 then '#34D399' -- green
  when 4 then '#A3E635' -- lime
  when 5 then '#F87171' -- red
  when 6 then '#A78BFA' -- violet
  when 7 then '#60A5FA' -- blue
  else '#FBBF24'         -- amber
end
where color is null;
