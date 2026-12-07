-- Add agent escalation flag to questions table so unresolved/difficult questions
-- can be flagged for human resolution.
alter table public.questions add column if not exists needs_human_resolution boolean default false;
