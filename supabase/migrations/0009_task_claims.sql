-- אמרתי לכם — track collected task rewards so a reward is granted once per
-- task per period (day/week). Paste into the Supabase SQL editor and run.
--
-- period = the Israeli day key (daily tasks) or the week-start ISO (weekly).
-- The composite PK makes claiming idempotent: a duplicate insert (already
-- collected this period) fails, so coins are never double-granted. RLS on,
-- service-role only.

create table if not exists public.task_claims (
  user_id    uuid not null references public.users(id) on delete cascade,
  task_key   text not null,
  period     text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, task_key, period)
);
alter table public.task_claims enable row level security;
