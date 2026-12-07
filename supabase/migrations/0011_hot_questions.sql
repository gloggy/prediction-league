-- אמרתי לכם — add the "שאלות חמות" (hot questions) category.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- It's a normal, selectable category in the "כללי" row, AND the app uses it as a
-- fallback: when a league's own categories have too few open daily questions, it
-- tops up from שאלות חמות (see getOpenQuestionsForLeague). Post broadly-interesting
-- questions here. Idempotent.

insert into public.categories (slug, name_he, active, color) values
  ('hot', 'שאלות חמות', true, '#FB7185')
on conflict (slug) do update
  set name_he = excluded.name_he, active = true;
