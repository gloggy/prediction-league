# Daily question bot — grounded generation + gated auto-publish

Creates and **auto-publishes** prediction questions once a day, one per active,
non-saturated category. Built to be **reliable** (no more "USD below 3.60" when
it's really 3.71) and **token-light**. Same off-platform pattern as the resolver:
slow LLM work runs in GitHub Actions; fast idempotent writes go through
`CRON_SECRET`-authed Vercel endpoints.

```
  GitHub Actions (daily, no timeout)            Vercel (fast, CRON_SECRET)
  scripts/agent-generator.mjs
   1. GET /api/cron/gen-context  ───────────►  categories + open counts + recent texts
   2. per category: ground → generate(1 LLM call, 3 candidates) → VALIDATE
   3. POST /api/cron/publish-question ───────►  insert (adminCreateQuestion) + gen-log
```

## The reliability gate (`scripts/question-rules.mjs`)

Every candidate must pass, else it's dropped + logged:
- **Grounded** (`scripts/grounding.mjs`, all keyless): the prompt is fed the live
  value — FX via `frankfurter.app`, crypto via CoinGecko — so numeric thresholds
  sit *near reality*. Numeric thresholds too far from the live value are rejected.
- **Uncertain**: the model returns `estimatedYesProbability`; anything outside
  ~[0.2, 0.8] (an obvious yes/no) is dropped.
- **Sane timing**: `opens < closes ≤ resolves`, `closes` in the future, horizon
  matches the wording ("this week" ⇒ ≤ ~8 days). Trivial slips are auto-fixed.

Grounded numeric questions carry `resolution_meta`, so they later **auto-resolve
free + exact** via the keyless resolvers (`scripts/resolvers/` fx/crypto/weather)
— creation and resolution share one source of truth.

## Token budget

Free grounding; **one LLM call per non-saturated category per day** (3 candidates
in that call, best passing one published); **web search disabled** for grounded
numeric categories; per-run caps (`MAX_CATEGORIES_PER_RUN`, `MAX_PUBLISH_PER_RUN`).

## Run it

- Schedule: `.github/workflows/generate.yml` (`0 4 * * *` ≈ 06:00 Israel). Needs the
  same repo secrets as the resolver: `APP_URL`, `CRON_SECRET`, `OPENROUTER_API_KEY`.
- **Dry run first** from the Actions tab (`workflow_dispatch`) — or locally:
  `DRY_RUN=1 APP_URL=… CRON_SECRET=… OPENROUTER_API_KEY=… node scripts/agent-generator.mjs`
  (prints what it *would* publish, writes nothing).
- Engine self-test (live grounding + validators, no key): `node scripts/test-generator.mjs`.
- Transparency: `/admin` → creator tab shows the last 24h (published + drop reasons),
  from `question_gen_log` (**migration 0026**). Code degrades gracefully without it.

The admin **manual** generator (`AICreator`) shares the same quality rules — its
candidates are pre-filtered for uncertainty + timing before you review them.
