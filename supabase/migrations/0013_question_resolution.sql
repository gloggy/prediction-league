-- אמרתי לכם — self-resolving ("consensus") questions.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- resolution:
--   'external'  (default) — settled by admin / the agent / a real-world outcome.
--   'consensus'           — Evergreen: auto-resolves at close to the option that
--                           MOST voters picked. No external truth needed; fully
--                           hands-off. See resolveDueConsensusQuestions in data.ts.
-- Idempotent.
alter table public.questions add column if not exists resolution text not null default 'external';
