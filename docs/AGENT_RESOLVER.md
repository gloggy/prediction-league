# Auto-resolution: how an agent resolves questions past their deadline

The principle: **never put the slow "did the event happen?" call inside a Vercel
function** (they time out at ~10s on Hobby / 60s on Pro). The app exposes two
**fast** endpoints; the **slow agent runs off-platform** (GitHub Actions, a
server, your laptop) where there is no timeout.

```
  ┌─────────────── agent runtime (no timeout) ───────────────┐
  │  scripts/agent-resolver.mjs                               │
  │   1. GET  /api/questions/pending-resolution   (fast)      │
  │   2. tryDeterministic(q) → resolveOne(q)  (free → paid)   │
  │   3. POST /api/resolve                          (fast)    │
  └──────────────────────────────────────────────────────────┘
                 │ Bearer CRON_SECRET
                 ▼
        Vercel app  →  Supabase   (thin, <1s, idempotent)
```

## Endpoints (both authed with `Authorization: Bearer <CRON_SECRET>`)

### `GET /api/questions/pending-resolution`
Returns questions whose `resolves_at` has passed and that aren't settled yet.
```json
{ "ok": true, "count": 2, "questions": [
  { "id": "…", "text_he": "…", "category": "מדדים", "categorySlug": "economy",
    "options": [{ "id": "a", "text_he": "כן" }, { "id": "b", "text_he": "לא" }],
    "is_market": false, "closes_at": "…", "resolves_at": "…" }
] }
```

### `POST /api/resolve`
One body shape per outcome (idempotent — `resolveQuestion`/`resolveMarketQuestion`
atomically claim the row, so retries and overlapping runs never double-settle):

| Action | Body | Effect |
|---|---|---|
| **Resolve** | `{ questionId, correctOptionId, evidence? }` | Scores votes / pays winning shares; stores `evidence` (best-effort). |
| **Retry later** | `{ questionId, retryLater: true }` | Backs off the next check (30m→90m→4h→12h→24h); auto-escalates once the schedule is exhausted. |
| **Postpone** | `{ questionId, postponeTo }` | Sets `resolves_at` to a far-future date (won't be polled until then). |
| **Escalate** | `{ questionId, needsHumanResolution: true }` | Flags for a human; drops out of the agent's pending list. |

Responses: `{ ok:true, resolved:true }` · `{ ok:true, nextAt, attempts }` (retry) ·
`{ ok:true, escalated:true }` · `409 already_resolved` · `422 bad_option` · `404 not_found`.

```bash
# Try it (replace SECRET / id / option):
curl -s -H "Authorization: Bearer $CRON_SECRET" \
  "$APP_URL/api/questions/pending-resolution"

curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" \
  -d '{"questionId":"…","correctOptionId":"a"}' "$APP_URL/api/resolve"
```

## The worker — `scripts/agent-resolver.mjs`
For each pending question it tries, in order:
1. **`tryDeterministic(q)`** (`scripts/resolvers.mjs`) — free, exact, KEY-LESS
   resolvers tried first: **weather** via Open-Meteo and **crypto price** via
   CoinGecko (`scripts/resolvers/`). They fire on yes/no questions carrying a
   `resolution_meta` blob (emitted by the creator agent, migration 0025) and cost
   zero web-search calls. Anything they can't handle returns null → the LLM path.
   Smoke-test against the live APIs: `node scripts/test-resolvers.mjs`. Add more
   resolvers (e.g. football via football-data.org) the same way.
2. **`resolveOne(q)`** — the paid `deepseek/deepseek-chat` + web-search fallback.
   It returns structured JSON and the worker:
   - **Confidence gate** — a RESOLVE below `CONFIDENCE_MIN` (0.85) becomes a
     backed-off retry, never a confident-wrong settlement.
   - **Backoff** — RETRY_LATER POSTs `{ retryLater:true }` so the next check is
     pushed out instead of re-hammered every 30 min; persistent uncertainty
     auto-escalates to a human.
   - **Evidence** — the model returns `reason` + `sources`, stored on the
     question (`resolution_evidence`) and shown to admins/players.

Run it locally against your sandbox:
```bash
APP_URL=http://localhost:3000 CRON_SECRET=… OPENROUTER_API_KEY=… node scripts/agent-resolver.mjs
```

> Needs Supabase migration **0024** (`resolve_attempts`, `resolution_evidence`).
> Without it the worker still runs — backoff falls back to a flat re-check and
> evidence simply isn't stored.

## Schedule it — `.github/workflows/resolve.yml`
Runs the worker in GitHub Actions (minutes-long jobs, no Vercel limit). Add repo
secrets `APP_URL`, `CRON_SECRET` (+ your agent's API key). `workflow_dispatch` lets
you run it manually now; uncomment the `schedule:` block to run it periodically.

> **Actions minutes (private repo):** free tier ≈ 2000 min/month, billed per run
> rounded up to 1 min. `*/30` ≈ 1,440/mo (safe); `*/20` ≈ 2,160/mo (over). Public
> repos get unlimited minutes. Alternatively, upgrade Vercel to Pro and use Vercel
> Cron (Hobby cron only fires once/day).

## Safety
- The **confidence gate** (≥0.85) and **backoff→escalate** are built in, so the
  agent defers rather than guesses, and stops polling questions it can't decide.
- Auto-settling **markets** pays out real (play-money) balances — wrong calls
  mispay holders. For extra caution you can resolve only non-market questions
  automatically and let a human confirm markets via `/admin` (the endpoint is
  idempotent, so manual resolution always works alongside the agent).
- The agent never needs the database — only `APP_URL` + `CRON_SECRET`. The DB
  credentials stay in the app's server env.
