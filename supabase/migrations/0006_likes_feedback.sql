-- אמרתי לכם — question likes (שוק התחזיות) + user feedback/suggestions.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- RLS is enabled with NO public policies: the anon/authenticated key is denied,
-- while the app's service-role client (which the server uses for all reads and
-- writes) bypasses RLS. This matches how the rest of the schema is accessed.

-- One like per user per question.
create table if not exists public.question_likes (
  user_id     uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);
alter table public.question_likes enable row level security;

-- User suggestions / feedback sent to the admin.
create table if not exists public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.users(id) on delete set null,
  message    text not null,
  created_at timestamptz not null default now(),
  resolved   boolean not null default false
);
alter table public.feedback enable row level security;
