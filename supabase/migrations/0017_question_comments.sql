-- אמרתי לכם — comments on שוק התחזיות bets (per market question).
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- RLS enabled with NO public policies: the anon/authenticated key is denied,
-- while the app's service-role client (used for all reads/writes) bypasses RLS.

create table if not exists public.question_comments (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  user_id     uuid references public.users(id) on delete set null,
  body        text not null,
  hidden      boolean not null default false, -- soft-hidden by moderation / a report
  created_at  timestamptz not null default now()
);
alter table public.question_comments enable row level security;
create index if not exists question_comments_question_idx on public.question_comments(question_id);
