-- אמרתי לכם — LMSR market: append-only trade log for the שוק התחזיות.
-- Paste into the Supabase dashboard SQL editor and run it (like the others).
--
-- Each row is one buy or sell against the automated market maker. The net
-- shares per outcome (q-vector) and every user's holdings are derived by summing
-- this log. `shares` is signed (+buy / -sell); `cost` is the signed צ׳קלים flow
-- charged by the AMM (+ paid by the trader / - received); `fee` is the trading
-- fee (always paid). RLS on, no public policies (service-role only), matching
-- the rest of the schema.

create table if not exists public.market_trades (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  option_id   text not null,
  shares      int  not null,           -- + buy, - sell
  cost        int  not null,           -- signed צ׳קלים paid to the AMM (+out / -in)
  fee         int  not null default 0, -- trading fee (always paid)
  created_at  timestamptz not null default now()
);
alter table public.market_trades enable row level security;
create index if not exists market_trades_q_idx on public.market_trades(question_id);
create index if not exists market_trades_u_idx on public.market_trades(user_id, created_at);
