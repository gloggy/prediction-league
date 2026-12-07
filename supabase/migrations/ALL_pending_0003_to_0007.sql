-- אמרתי לכם — consolidated pending migrations (0003 → 0007), idempotent.
-- Paste this whole file into the Supabase dashboard SQL editor and run once.
-- Safe to re-run: every statement is guarded (IF NOT EXISTS / WHERE / ON CONFLICT).

-- ── Category accent color (0003 + 0004) ─────────────────────────────────────
alter table public.categories add column if not exists color text;
update public.categories set color = case ((id - 1) % 9)
  when 0 then '#FB923C' when 1 then '#F472B6' when 2 then '#38BDF8'
  when 3 then '#34D399' when 4 then '#A3E635' when 5 then '#F87171'
  when 6 then '#A78BFA' when 7 then '#60A5FA' else '#FBBF24'
end
where color is null;

-- ── Category edits (0004): rename two, add two ──────────────────────────────
update public.categories set name_he = 'גיאופוליטיקה' where name_he = 'ביטחון וגיאופוליטיקה';
update public.categories set name_he = 'מדדים'       where name_he = 'כלכלה';
insert into public.categories (slug, name_he, active, color) values
  ('euroleague',       'יורוליג',          true, '#22D3EE'),
  ('israeli_politics', 'פוליטיקה ישראלית', true, '#818CF8')
on conflict (slug) do nothing;

-- ── Name-change counter (0005) ──────────────────────────────────────────────
alter table public.users add column if not exists name_changes_used int not null default 0;

-- ── Question likes + feedback (0006) ────────────────────────────────────────
create table if not exists public.question_likes (
  user_id     uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);
alter table public.question_likes enable row level security;

create table if not exists public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.users(id) on delete set null,
  message    text not null,
  created_at timestamptz not null default now(),
  resolved   boolean not null default false
);
alter table public.feedback enable row level security;

-- ── LMSR market trade log (0007) ────────────────────────────────────────────
create table if not exists public.market_trades (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  option_id   text not null,
  shares      int  not null,
  cost        int  not null,
  fee         int  not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.market_trades enable row level security;
create index if not exists market_trades_q_idx on public.market_trades(question_id);
create index if not exists market_trades_u_idx on public.market_trades(user_id, created_at);
