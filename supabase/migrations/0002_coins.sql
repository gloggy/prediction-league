-- Atomic coin adjustment. Without this, coin changes were read-modify-write on a
-- snapshot value, so two changes landing at once (e.g. a streak bonus + a bet)
-- could clobber each other. This does `coins = coins + delta` in a single atomic
-- UPDATE, so concurrent changes all apply. The app calls it via supabase rpc().
-- Paste this whole file into the Supabase SQL editor (new project) and run it.

create or replace function public.adjust_coins(p_user uuid, p_delta int)
returns int
language sql
security definer
set search_path = public
as $$
  update public.users
     set coins = coins + p_delta
   where id = p_user
  returning coins;
$$;

grant execute on function public.adjust_coins(uuid, int) to service_role, authenticated;
