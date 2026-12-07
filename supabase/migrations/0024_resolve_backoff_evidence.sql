-- Auto-resolution agent: exponential backoff + stored evidence.
--
-- resolve_attempts: how many RETRY_LATER backoff steps a question has taken. The
--   agent no longer re-checks every 30 min; each "not decidable yet" pushes the
--   next check further out (30m → 90m → 4h → 12h → 24h) and after the last step
--   the question auto-escalates to a human instead of being polled forever. This
--   is the main cost lever for the resolver's web-search calls.
--
-- resolution_evidence: the sources / short reasoning the agent (or an admin)
--   recorded when settling the question — for auditing and to show players *why*
--   a result was decided (trust). Only auto-resolves above a confidence floor
--   carry it; the value is best-effort (resolution still succeeds without it).
alter table public.questions add column if not exists resolve_attempts int not null default 0;
alter table public.questions add column if not exists resolution_evidence text;
