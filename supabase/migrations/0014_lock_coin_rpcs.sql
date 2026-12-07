-- אמרתי לכם — SECURITY FIX: lock down the coin RPCs.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- adjust_coins / try_spend_coins are SECURITY DEFINER (they bypass RLS). They were
-- executable by `authenticated` (and by PUBLIC, the Postgres default for new
-- functions), which let ANY signed-in user call them directly through the public
-- PostgREST endpoint with their own JWT — e.g.
--   POST {SUPABASE_URL}/rest/v1/rpc/adjust_coins  {"p_user":"<anyone>","p_delta":1000000}
-- and mint/destroy coins at will, bypassing every in-app guard.
--
-- The app ONLY ever calls these via the service-role admin client (server-side),
-- so restrict execute to service_role. No functional impact. Idempotent.

revoke execute on function public.adjust_coins(uuid, int) from public, anon, authenticated;
revoke execute on function public.try_spend_coins(uuid, int) from public, anon, authenticated;
grant  execute on function public.adjust_coins(uuid, int) to service_role;
grant  execute on function public.try_spend_coins(uuid, int) to service_role;
