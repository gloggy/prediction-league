// Daily question bot — runs OFF Vercel (GitHub Actions, no timeout). For each
// active, non-saturated category it: grounds in real values, generates a few
// candidates in ONE LLM call, validates them, and auto-publishes the best one
// that passes the quality gate (drops + logs the rest). Mirrors the resolver:
// slow work here, fast idempotent writes via CRON_SECRET endpoints.
//
// Env: APP_URL, CRON_SECRET, OPENROUTER_API_KEY.  DRY_RUN=1 → print, don't publish.
import { groundForCategory } from "./grounding.mjs";
import { buildMessages, GEN_SCHEMA, gradeCandidate, parseMeta } from "./question-rules.mjs";

const APP_URL = process.env.APP_URL;
const CRON_SECRET = process.env.CRON_SECRET;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const DRY = process.env.DRY_RUN === "1";

if (!APP_URL || !CRON_SECRET || !OPENROUTER_API_KEY) {
  console.log("agent-generator: APP_URL / CRON_SECRET / OPENROUTER_API_KEY not set — skipping.");
  process.exit(0);
}
const HEADERS = { Authorization: `Bearer ${CRON_SECRET}` };

// Token/spend guards.
const OPEN_TARGET = 4;            // skip categories already holding ≥ this many open Qs
const MAX_CATEGORIES_PER_RUN = 8; // cap LLM calls per day
const MAX_PUBLISH_PER_RUN = 8;
const CANDIDATES = 3;            // generated per call; we publish the best passing one

async function generate(cat) {
  const grounding = await groundForCategory(cat); // null for non-numeric categories
  const useWeb = !grounding;                       // grounded → skip web (faster/cheaper/reliable)
  const nowHe = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });
  const messages = buildMessages({
    categoryName: cat.name_he, factsText: grounding?.factsText ?? "",
    count: CANDIDATES, avoid: cat.recent, nowHe,
  });

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENROUTER_API_KEY}` },
    body: JSON.stringify({
      model: "deepseek/deepseek-chat",
      ...(useWeb ? { plugins: [{ id: "web" }] } : {}),
      max_tokens: 1600,
      response_format: GEN_SCHEMA,
      messages,
    }),
  });
  if (!res.ok) { console.error(`  OpenRouter ${res.status} for ${cat.name_he}`); return { winner: null, reason: `llm_${res.status}` }; }

  let parsed;
  try {
    const data = await res.json();
    parsed = JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
  } catch { return { winner: null, reason: "bad_llm_json" }; }
  const cands = Array.isArray(parsed?.questions) ? parsed.questions : [];
  if (cands.length === 0) return { winner: null, reason: "no_candidates" };

  const graded = cands.map((q) => gradeCandidate(q, { values: grounding?.values ?? null }));
  const passing = graded.filter((g) => g.ok).sort((a, b) => b.score - a.score);
  if (passing.length === 0) return { winner: null, reason: graded[0]?.reason ?? "all_failed" };
  return { winner: passing[0].q, prob: passing[0].prob };
}

async function post(body) {
  const res = await fetch(`${APP_URL}/api/cron/publish-question`, {
    method: "POST", headers: { ...HEADERS, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return res.json().catch(() => ({}));
}

async function main() {
  const ctxRes = await fetch(`${APP_URL}/api/cron/gen-context`, { headers: HEADERS });
  if (!ctxRes.ok) throw new Error(`gen-context ${ctxRes.status}`);
  const { categories } = await ctxRes.json();

  const candidates = (categories ?? []).filter((c) => c.openCount < OPEN_TARGET).slice(0, MAX_CATEGORIES_PER_RUN);
  console.log(`${categories?.length ?? 0} categories, ${candidates.length} need questions${DRY ? " (DRY RUN)" : ""}.`);

  let published = 0, dropped = 0;
  for (const cat of candidates) {
    if (published >= MAX_PUBLISH_PER_RUN) break;
    let out;
    try { out = await generate(cat); }
    catch (e) { console.error(`  generate error (${cat.name_he}):`, e.message); out = { winner: null, reason: "exception" }; }

    if (!out.winner) {
      console.log(`· drop ${cat.name_he}: ${out.reason}`);
      dropped++;
      if (!DRY) await post({ logDrop: { category_id: cat.id, topic: cat.name_he, drop_reason: out.reason } });
      continue;
    }

    const w = out.winner;
    const payload = {
      publish: {
        text_he: w.text_he, options: w.options,
        opens_at: w.opens_at, closes_at: w.closes_at, resolves_at: w.resolves_at,
        category_id: cat.id, topic: cat.name_he,
        est_probability: out.prob, resolution_meta: parseMeta(w.resolution_meta),
      },
    };
    if (DRY) { console.log(`✓ [dry] ${cat.name_he}: "${w.text_he}" (p≈${out.prob})`); published++; continue; }
    const r = await post(payload);
    if (r.ok) { console.log(`✓ ${cat.name_he}: "${w.text_he}"`); published++; }
    else { console.error(`✗ publish failed (${cat.name_he}): ${r.error ?? "?"}`); dropped++; }
  }
  console.log(`done. published ${published}, dropped ${dropped}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
