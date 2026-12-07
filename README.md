# Prediction League (אמרתי לכם)

A Hebrew, right-to-left, mobile-first **PWA** where a group of friends create a
**league**, answer a **daily prediction question**, climb a **leaderboard**, and
trade a play-money **prediction market** priced by an automated market maker.

> **Stack:** Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS ·
> Supabase (Postgres + Auth + RLS) · Vercel · GitHub Actions

## Highlights

- **Prediction market (LMSR).** Prices come from Hanson's logarithmic market
  scoring rule ([`lib/lmsr.ts`](lib/lmsr.ts)): pure functions for cost,
  price and buy/sell quotes, with built-in slippage and a trade fee.
- **Concurrency-safe economy.** Coin balances change only through Postgres RPCs
  (`adjust_coins`, `try_spend_coins`, `try_sell_shares`), so balances can't go
  negative under parallel requests; votes, trades and reward claims are
  idempotent via unique constraints.
- **LLM question pipeline.** A daily GitHub Actions job generates candidate
  questions, grounds them in live data, and only auto-publishes the ones that
  pass a rule-based validation gate ([docs/AGENT_GENERATOR.md](docs/AGENT_GENERATOR.md)).
- **Automatic resolution.** Questions past their deadline are resolved first by
  deterministic data sources, then by an LLM with evidence, outside the
  serverless time limit ([docs/AGENT_RESOLVER.md](docs/AGENT_RESOLVER.md)).
- **Server-first architecture.** Server Components for reads, Server Actions for
  every mutation, with permissions re-checked on the server.
- **PWA polish.** Web-push notifications, generated app icons and share cards
  (`next/og`), SVG charts with no charting library, full RTL layout.

---

## Quick start

```bash
npm install                      # Node 20+
cp .env.example .env.local       # fill in your own values
# apply supabase/migrations/ in order (Supabase SQL editor or CLI)
node scripts/seed-content.cjs    # optional: starter leagues + questions
npm run dev                      # http://localhost:3000
```

### Environment variables

| Var | What it is | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (RLS-gated) | no |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key, server only | **yes** |
| `ADMIN_EMAIL` | Comma-separated Google emails that get `/admin` | no |
| `CRON_SECRET` | Protects the scheduler / agent endpoints | **yes** |
| `APP_URL` | Base URL the agents call | no |
| `OPENROUTER_API_KEY` | LLM access for the question agents | **yes** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web-push keys | private key **yes** |

`.env.local` is gitignored. Never commit real keys.

---

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type-check only |

---

## How the code is organized

- **`app/`** — App Router routes (server components by default). Notable:
  `today/` (daily question), `league/[id]/`, `explore/` (join), `market/` +
  `market/[id]/` (prediction market), `profile/`, `admin/`, `welcome/`
  (onboarding), `auth/callback/` (Google OAuth), `api/cron/tick/` (scheduler).
- **`app/actions.ts`** — server actions; all mutations live here and re-validate
  permissions server-side (don't trust the client).
- **`lib/data.ts`** — the domain layer. All reads/writes go through the Supabase
  **service-role admin client** and a per-request snapshot of the tables
  (`getDb()`), so a missing table degrades to empty instead of crashing.
- **`lib/lmsr.ts`** — pure LMSR market-maker math (Hanson's logarithmic market
  scoring rule).
- **`lib/auth.ts`**, **`lib/supabase/`** — session + Supabase clients
  (server/admin).
- **`lib/time.ts`** — all date logic is **Asia/Jerusalem** wall-clock.
- **`lib/constants.ts`** — tunables (LMSR `b`, trade fee, rate limits, name
  rules, currency name "צ׳קלים").
- **`components/`** — UI. RTL-first; theming via Tailwind CSS variables.
- **`supabase/migrations/`** — SQL schema, applied in order.

### Conventions worth knowing

- **Atomic money ops** use Postgres RPCs (`adjust_coins`, `try_spend_coins`) so
  balances can't go negative under concurrency.
- **Idempotent writes** (votes, task reward claims, trades) rely on PKs/unique
  constraints — safe against double-submits.
- The app/PWA icon is **generated** at `app/icon.tsx` / `app/apple-icon.tsx`
  (no binary asset) via `next/og`.

---

## Deploy

Built for **Vercel**. Deploy with the Vercel CLI from the project root:

```bash
npx vercel --prod
```

Set the same env vars in the Vercel project (*Settings → Environment
Variables*).

---

## Windows note: the next/og patch

`@vercel/og` (bundled in Next) loads its font/wasm with
`fileURLToPath(path.join(import.meta.url, "../file"))`, which corrupts the
`file://` URL on Windows and 500s every generated image (icons, share cards).
`scripts/patch-og.mjs` rewrites those calls to
`new URL("./file", import.meta.url)`. It runs automatically via `postinstall`,
so it survives `npm install`. No-op on Linux/Vercel.

---

## Notes

- No real-money integrations of any kind — coins are play money.
- Hebrew / RTL throughout; UI copy is in Hebrew.
