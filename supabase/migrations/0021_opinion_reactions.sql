-- Emoji reactions on opinion-wall posts: one reaction per user per post (the
-- table already has PK (post_id, user_id)). Existing likes become ❤️.
alter table opinion_post_likes add column if not exists reaction text not null default '❤️';
