-- אמרתי לכם — full schema, RLS, triggers, seed categories.
-- Paste this whole file into the Supabase dashboard SQL editor and run it.
-- Matches lib/types.ts (including coins, the prediction market, public leagues,
-- banners/avatars, and onboarding). Identity comes from Supabase Auth; a trigger
-- mirrors each new auth user into public.users and starts them un-onboarded.

-- ── Extensions ──────────────────────────────────────────────────────────────
create extension if not exists pgcrypto; -- gen_random_uuid()

-- ── Tables ──────────────────────────────────────────────────────────────────
create table if not exists public.users (
  id                    uuid primary key,            -- = auth.users.id for real users
  display_name          text not null default '',
  email                 text,
  avatar_color          text not null default '#60A5FA',
  avatar_icon           text,                        -- chosen emoji "logo" (else initials)
  banner                text not null default 'gold',
  banned                boolean not null default false,
  last_results_seen_at  timestamptz not null default now(),
  created_at            timestamptz not null default now(),
  -- daily streak
  current_streak            int not null default 0,
  longest_streak            int not null default 0,
  last_vote_date            text,                    -- Jerusalem date key "Y-M-D"
  streak_freezes_available  int not null default 1,
  last_freeze_grant_date    text,
  -- prediction market
  coins                 int not null default 100,
  -- profile / onboarding
  last_name_change_at   timestamptz,
  onboarded             boolean not null default true
);

create table if not exists public.categories (
  id      serial primary key,
  slug    text not null unique,
  name_he text not null,
  active  boolean not null default true
);

create table if not exists public.leagues (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  creator_id  uuid not null references public.users(id) on delete cascade,
  invite_code text not null unique,
  is_public   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.league_categories (
  league_id   uuid not null references public.leagues(id) on delete cascade,
  category_id int  not null references public.categories(id) on delete cascade,
  primary key (league_id, category_id)
);

create table if not exists public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id   uuid not null references public.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  prev_rank int,                                     -- snapshot for ▲/▼ movement
  primary key (league_id, user_id)
);

create table if not exists public.questions (
  id                uuid primary key default gen_random_uuid(),
  text_he           text not null,
  category_id       int not null references public.categories(id),
  options           jsonb not null,                 -- [{id,text_he}]
  opens_at          timestamptz not null,
  closes_at         timestamptz not null,
  resolves_at       timestamptz,
  correct_option_id text,
  status            text not null default 'draft'
                    check (status in ('draft','open','closed','resolved','cancelled')),
  is_market         boolean not null default false, -- parimutuel market question
  created_at        timestamptz not null default now()
);

create table if not exists public.votes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users(id) on delete cascade,
  question_id    uuid not null references public.questions(id) on delete cascade,
  option_id      text not null,
  league_id      uuid not null references public.leagues(id) on delete cascade,
  is_correct     boolean,
  points_awarded int not null default 0,
  voted_at       timestamptz not null default now(),
  unique (user_id, question_id, league_id)
);

create table if not exists public.market_bets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  option_id   text not null,
  coins_bet   int  not null,
  created_at  timestamptz not null default now(),
  unique (user_id, question_id)
);

create index if not exists votes_league_idx     on public.votes (league_id);
create index if not exists votes_question_idx   on public.votes (question_id);
create index if not exists questions_status_idx on public.questions (status);
create index if not exists mb_question_idx       on public.market_bets (question_id);

-- ── Helper functions (SECURITY DEFINER to avoid RLS recursion) ───────────────
create or replace function public.is_league_member(p_league uuid, p_user uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.league_members m
                 where m.league_id = p_league and m.user_id = p_user);
$$;

create or replace function public.shares_league(p_user uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.league_members a
    join public.league_members b on a.league_id = b.league_id
    where a.user_id = auth.uid() and b.user_id = p_user);
$$;

create or replace function public.is_public_league(p_league uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.leagues l where l.id = p_league and l.is_public);
$$;

create or replace function public.in_public_league(p_user uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.league_members m
                 join public.leagues l on l.id = m.league_id
                 where m.user_id = p_user and l.is_public);
$$;

-- Mirror new auth users into public.users (name from Google profile, un-onboarded).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  colors text[] := array['#F87171','#FBBF24','#34D399','#60A5FA','#A78BFA','#F472B6','#FB923C'];
begin
  insert into public.users (id, display_name, email, avatar_color, onboarded)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name',
             split_part(coalesce(new.email,''),'@',1)),
    new.email,
    colors[1 + floor(random() * array_length(colors,1))::int],
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ── Grants (RLS still gates rows; service_role bypasses RLS) ──────────────────
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ── Row Level Security ───────────────────────────────────────────────────────
alter table public.users             enable row level security;
alter table public.categories        enable row level security;
alter table public.leagues           enable row level security;
alter table public.league_categories enable row level security;
alter table public.league_members    enable row level security;
alter table public.questions         enable row level security;
alter table public.votes             enable row level security;
alter table public.market_bets       enable row level security;

-- users: read self, league-mates, and members of public leagues; update self.
create policy users_read on public.users for select to authenticated
  using (id = auth.uid() or public.shares_league(id) or public.in_public_league(id));
create policy users_update_self on public.users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- categories: any signed-in user can read (writes via service role).
create policy categories_read on public.categories for select to authenticated using (true);

-- leagues: members + public leagues read; creator inserts/updates.
create policy leagues_read on public.leagues for select to authenticated
  using (is_public or public.is_league_member(id, auth.uid()));
create policy leagues_insert on public.leagues for insert to authenticated
  with check (creator_id = auth.uid());
create policy leagues_update on public.leagues for update to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());

-- league_categories: members + public read; league creator writes.
create policy lc_read on public.league_categories for select to authenticated
  using (public.is_public_league(league_id) or public.is_league_member(league_id, auth.uid()));
create policy lc_write on public.league_categories for all to authenticated
  using (exists (select 1 from public.leagues l where l.id = league_id and l.creator_id = auth.uid()))
  with check (exists (select 1 from public.leagues l where l.id = league_id and l.creator_id = auth.uid()));

-- league_members: members + public read; you may add yourself (join).
create policy lm_read on public.league_members for select to authenticated
  using (public.is_public_league(league_id) or public.is_league_member(league_id, auth.uid()));
create policy lm_insert_self on public.league_members for insert to authenticated
  with check (user_id = auth.uid());

-- questions: any signed-in user can read (filtered by league categories in app).
create policy questions_read on public.questions for select to authenticated using (true);

-- votes: read votes in leagues you belong to or public leagues; insert your own.
create policy votes_read on public.votes for select to authenticated
  using (public.is_public_league(league_id) or public.is_league_member(league_id, auth.uid()));
create policy votes_insert_own on public.votes for insert to authenticated
  with check (user_id = auth.uid() and public.is_league_member(league_id, auth.uid()));

-- market_bets: market is global — any signed-in user reads (for live odds);
-- insert only your own. Coin deduction/payout happens via the service role.
create policy mb_read on public.market_bets for select to authenticated using (true);
create policy mb_insert_own on public.market_bets for insert to authenticated
  with check (user_id = auth.uid());

-- ── Seed the launch categories ───────────────────────────────────────────────
insert into public.categories (slug, name_he) values
  ('nba','NBA'),
  ('big_brother','האח הגדול'),
  ('weather','מזג אוויר'),
  ('dollar','שקל/דולר'),
  ('israeli_football','כדורגל ישראלי'),
  ('news','חדשות'),
  ('lifestyle','חיי יומיום'),
  ('mundial','מונדיאל'),
  ('geopolitics','ביטחון וגיאופוליטיקה'),
  ('economy','כלכלה')
on conflict (slug) do nothing;
