-- אמרתי לכם — atomic market SELL, so concurrent sells of the same position can't
-- oversell and mint צ׳קלים. Paste into the Supabase SQL editor and run.
--
-- buyShares already settles atomically (try_spend_coins). Sells used a
-- read-then-write: the "do you hold enough shares?" check read the per-request
-- snapshot, so two sells fired together could both pass and over-credit coins.
-- This function locks the user row (FOR UPDATE) and re-checks holdings against
-- the COMMITTED trade log before inserting the sell + crediting proceeds — all in
-- one transaction. Returns true on success, false if the user doesn't hold
-- p_amount shares of (question, option). sellShares falls back to the old path if
-- this isn't installed yet.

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

-- Service-role only (the app calls it via the admin client), matching the other coin RPCs.
revoke execute on function public.try_sell_shares(uuid, uuid, text, int, int, int, int) from public, anon, authenticated;
grant  execute on function public.try_sell_shares(uuid, uuid, text, int, int, int, int) to service_role;
