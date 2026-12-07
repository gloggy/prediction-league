-- אמרתי לכם — CONSOLIDATED pending migrations (0008 → 0015).
-- Paste this WHOLE file into the Supabase dashboard SQL editor and run it ONCE.
-- Everything here is idempotent and safe to re-run, regardless of which of the
-- individual migrations you've already applied. Fixes the task-reward collection
-- (needs task_claims), the category set, Evergreen questions, the coin-RPC
-- security hole, and the atomic market sell — all at once.

-- ── 0008: atomic coin spend ──────────────────────────────────────────────────
create or replace function public.try_spend_coins(p_user uuid, p_amount int)
returns boolean language plpgsql security definer set search_path = public as $$
declare affected int;
begin
  update public.users set coins = coins - p_amount
    where id = p_user and coins >= p_amount;
  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;

-- ── 0009: task reward claims (makes "אספו צ׳קלים" work) ───────────────────────
create table if not exists public.task_claims (
  user_id    uuid not null references public.users(id) on delete cascade,
  task_key   text not null,
  period     text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, task_key, period)
);
alter table public.task_claims enable row level security;

-- ── 0010: the 20 themed categories ───────────────────────────────────────────
alter table public.categories add column if not exists active boolean not null default true;
alter table public.categories add column if not exists color  text;

insert into public.categories (slug, name_he, active, color) values
  ('israeli_football', 'כדורגל ישראלי',    true, '#34D399'),
  ('nba',              'NBA',              true, '#FB923C'),
  ('euroleague',       'יורוליג',          true, '#22D3EE'),
  ('mundial',          'מונדיאל',          true, '#60A5FA'),
  ('champions_league', 'ליגת האלופות',     true, '#6366F1'),
  ('tennis',           'טניס',             true, '#A3E635'),
  ('dollar',           'שקל/דולר',         true, '#FBBF24'),
  ('economy',          'מדדים',            true, '#F472B6'),
  ('us_stocks',        'בורסה אמריקאית',   true, '#2DD4BF'),
  ('news',             'חדשות',            true, '#F87171'),
  ('geopolitics',      'גיאופוליטיקה',     true, '#FB7185'),
  ('israeli_politics', 'פוליטיקה ישראלית', true, '#818CF8'),
  ('elections',        'בחירות וסקרים',    true, '#FACC15'),
  ('big_brother',      'האח הגדול',        true, '#F59E0B'),
  ('movies_series',    'קולנוע וסדרות',    true, '#E879F9'),
  ('tv',               'טלוויזיה',         true, '#F9A8D4'),
  ('weather',          'מזג אוויר',        true, '#38BDF8'),
  ('lifestyle',        'חיי יומיום',       true, '#A78BFA'),
  ('ai',               'בינה מלאכותית',    true, '#C084FC'),
  ('public_transport', 'תחבורה ציבורית',   true, '#94A3B8')
on conflict (slug) do update set name_he = excluded.name_he, active = true;

-- ── 0011: שאלות חמות ──────────────────────────────────────────────────────────
insert into public.categories (slug, name_he, active, color) values
  ('hot', 'שאלות חמות', true, '#FB7185')
on conflict (slug) do update set name_he = excluded.name_he, active = true;

-- ── 0012: activity levels + backup categories ────────────────────────────────
alter table public.categories add column if not exists activity text not null default 'daily';
update public.categories set activity = 'daily'
  where slug in ('dollar','economy','us_stocks','weather','news');
update public.categories set activity = 'event'
  where slug in ('israeli_football','nba','euroleague','tennis','big_brother','movies_series','tv','geopolitics','israeli_politics','elections');
update public.categories set activity = 'seasonal'
  where slug in ('mundial','champions_league');
update public.categories set activity = 'backup'
  where slug in ('hot','lifestyle','ai','public_transport');
insert into public.categories (slug, name_he, active, color, activity) values
  ('this_or_that',     'זה או זה',   true, '#14B8A6', 'backup'),
  ('league_questions', 'שאלות ליגה', true, '#84CC16', 'backup')
on conflict (slug) do update set name_he = excluded.name_he, active = true, activity = 'backup';

-- Deactivate anything not in the final active set (hides from the picker; keeps ids/history).
update public.categories set active = false
  where slug not in (
    'israeli_football','nba','euroleague','mundial','champions_league','tennis',
    'dollar','economy','us_stocks',
    'news','geopolitics','israeli_politics','elections',
    'big_brother','movies_series','tv',
    'weather','lifestyle','ai','public_transport',
    'hot','this_or_that','league_questions'
  );

-- ── 0013: self-resolving (consensus) questions ───────────────────────────────
alter table public.questions add column if not exists resolution text not null default 'external';

-- ── 0014: SECURITY — lock the coin RPCs to service_role only ──────────────────
revoke execute on function public.adjust_coins(uuid, int)    from public, anon, authenticated;
revoke execute on function public.try_spend_coins(uuid, int) from public, anon, authenticated;
grant  execute on function public.adjust_coins(uuid, int)    to service_role;
grant  execute on function public.try_spend_coins(uuid, int) to service_role;

-- ── 0015: atomic market SELL (prevents the concurrent-oversell coin mint) ─────
create or replace function public.try_sell_shares(
  p_user uuid, p_question uuid, p_option text,
  p_amount int, p_cost int, p_fee int, p_net int
) returns boolean language plpgsql security definer set search_path = public as $$
declare held int;
begin
  perform 1 from public.users where id = p_user for update; -- serialize this user's trades
  select coalesce(sum(shares), 0) into held
    from public.market_trades
    where user_id = p_user and question_id = p_question and option_id = p_option;
  if held < p_amount then
    return false;
  end if;
  insert into public.market_trades (user_id, question_id, option_id, shares, cost, fee)
    values (p_user, p_question, p_option, -p_amount, p_cost, p_fee);
  update public.users set coins = coins + p_net where id = p_user;
  return true;
end;
$$;
revoke execute on function public.try_sell_shares(uuid, uuid, text, int, int, int, int) from public, anon, authenticated;
grant  execute on function public.try_sell_shares(uuid, uuid, text, int, int, int, int) to service_role;
