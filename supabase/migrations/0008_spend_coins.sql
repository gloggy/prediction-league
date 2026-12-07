-- אמרתי לכם — atomic coin spend, so concurrent market trades can't overspend
-- or push a balance negative. Paste into the Supabase SQL editor and run.
--
-- Deducts p_amount only if the balance can cover it, in a single statement;
-- returns true on success, false if there weren't enough צ׳קלים. buyShares uses
-- this instead of a read-then-write (which races under the per-request snapshot).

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

grant execute on function public.try_spend_coins(uuid, int) to service_role, authenticated;
