-- אמרתי לכם — a "כללי" (general) category, used as the default for opinion polls.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- It's a normal, selectable category. Until this runs, opinion polls fall back
-- to the league's first category, so nothing breaks.

insert into public.categories (slug, name_he, active, color) values
  ('general', 'כללי', true, '#94A3B8')
on conflict (slug) do update set name_he = excluded.name_he, active = true;
