-- Strategic tracking for the daily auto-generation bot. One row per generation
-- ATTEMPT (published or dropped), so we can see what the bot is doing, why
-- questions were rejected, and balance category coverage over time.
-- Best-effort writes — the bot still runs if this table is absent.
create table if not exists public.question_gen_log (
  id text primary key,
  category_id int,
  topic text,
  status text not null,            -- 'published' | 'dropped'
  drop_reason text,                -- why it was rejected (null when published)
  est_probability numeric,         -- model's estimated "yes" probability
  question_id text,                -- the published question (null when dropped)
  created_at timestamptz not null default now()
);

create index if not exists question_gen_log_created_idx on public.question_gen_log (created_at desc);
