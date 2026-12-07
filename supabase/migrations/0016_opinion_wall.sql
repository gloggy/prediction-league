-- אמרתי לכם — per-league opinion polls + the community opinion wall.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- RLS is enabled with NO public policies: the anon/authenticated key is denied,
-- while the app's service-role client (used for all reads/writes) bypasses RLS —
-- same pattern as the rest of the schema.

-- 1) Per-league opinion (consensus) questions. league_id NULL = a global
--    "default" poll, shown to any league that has no opinion polls of its own.
--    A league manager's polls carry their league_id. The column just rides along
--    on the existing questions table.
alter table public.questions
  add column if not exists league_id uuid references public.leagues(id) on delete cascade;
create index if not exists questions_league_id_idx on public.questions(league_id);

-- 2) The opinion wall — short free-text posts ("מה אומרים?"), scoped to a league.
--    `hidden` lets a report/moderation soft-hide a post without deleting it.
create table if not exists public.opinion_posts (
  id         uuid primary key default gen_random_uuid(),
  league_id  uuid not null references public.leagues(id) on delete cascade,
  user_id    uuid references public.users(id) on delete set null,
  body       text not null,
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.opinion_posts enable row level security;
create index if not exists opinion_posts_league_idx on public.opinion_posts(league_id);

-- One like per user per post (drives the "most liked first" ordering).
create table if not exists public.opinion_post_likes (
  post_id    uuid not null references public.opinion_posts(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.opinion_post_likes enable row level security;
