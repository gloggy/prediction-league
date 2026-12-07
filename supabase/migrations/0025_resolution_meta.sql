-- Structured resolution hint for the keyless deterministic resolvers
-- (scripts/resolvers/*). The creator agent fills this for weather / crypto-price
-- yes-no questions, e.g.:
--   {"type":"weather","location":"Tel Aviv","date":"2026-06-15",
--    "metric":"precipitation","op":">","value":0}
--   {"type":"crypto_price","coin":"bitcoin","currency":"usd","op":">","value":100000}
-- The agent then settles them from Open-Meteo / CoinGecko (free, no key) instead
-- of a paid web search. NULL for every other question. Code degrades gracefully
-- without this column (questions just fall through to the LLM path).
alter table public.questions add column if not exists resolution_meta jsonb;
