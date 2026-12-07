-- Up to 3 category tags per question (opinion polls pick a theme group, then
-- tag 1-3 categories from it). The first tag doubles as the primary
-- category_id, so everything that reads category_id keeps working.
alter table questions add column if not exists tag_ids integer[] not null default '{}';
