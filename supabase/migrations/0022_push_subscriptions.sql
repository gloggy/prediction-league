-- Web Push subscriptions for the daily reminder + streak-save notification.
-- One row per device/browser (endpoint is unique). RLS enabled with no public
-- policies — only the service-role client (app) reads/writes, same as the rest.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

-- Per-user dedup so the cron sends at most one reminder per Israeli day.
alter table public.users add column if not exists last_push_on text;
