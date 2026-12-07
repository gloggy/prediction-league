// Agent resolver worker — runs where there is NO serverless timeout (GitHub
// Actions, your own server, or your laptop). It:
//   1. fetches questions past their deadline from the app (fast endpoint),
//   2. asks your agent to decide each outcome (the slow part — LLM/web-search),
//   3. posts each result back to the app (fast endpoint, idempotent).
//
// The app's Vercel functions stay tiny and fast; all slow work lives here, so the
// 10s/60s function limit is irrelevant. Run it as often as you like.
//
// Env required:  APP_URL (e.g. https://your-app.vercel.app),  CRON_SECRET
// Add your agent's API key(s) as env too (e.g. ANTHROPIC_API_KEY) and use them in resolveOne().
//
// SAFE BY DEFAULT: resolveOne() returns null until YOU implement it, so a run
// just lists the pending questions and resolves nothing (a dry run). Nothing is
// auto-settled — especially markets — until you wire in real logic.

import { tryDeterministic } from "./resolvers.mjs";

const APP_URL = process.env.APP_URL;
const CRON_SECRET = process.env.CRON_SECRET;

if (!APP_URL || !CRON_SECRET) {
  console.log("agent-resolver: APP_URL / CRON_SECRET not set — skipping (configure to enable).");
  process.exit(0); // not an error: lets a scheduled run no-op quietly before setup
}
const HEADERS = { Authorization: `Bearer ${CRON_SECRET}` };

// Only AUTO-RESOLVE when the model is this sure; below it we back off and try
// again later rather than risk a confident-wrong settlement (a wrong result is
// far more damaging to the game than a slightly delayed one).
const CONFIDENCE_MIN = 0.85;

/**
 * Decide the outcome of one question. q = {
 *   id, text_he, options: [{ id, text_he }], is_market, category, categorySlug,
 *   closes_at, resolves_at
 * }
 * Return { correctOptionId, evidence } to resolve it, or null to skip this run.
 *
 * TODO: plug your agent in here. Sketch:
 *
 *   const answer = await myAgent.decide(q.text_he, q.options); // LLM + web search
 *   // map the agent's chosen answer back to an option id:
 *   const opt = q.options.find((o) => o.text_he === answer.optionText);
 *   if (!opt || answer.confidence < 0.8) return null;          // skip if unsure
 *   return { correctOptionId: opt.id, evidence: answer.sources };
 */
async function resolveOne(q) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.error("Missing OPENROUTER_API_KEY");
    return null;
  }

  const systemPrompt = `You are a resolution agent for a prediction market. Your ONLY job: determine if a real-world event has definitively occurred.

Current time in Israel: ${new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" })}

RULES (follow strictly):
1. RESOLVE only if the outcome is **100% certain** from publicly available information (news, official sources, verifiable data).
2. RETRY_LATER if: event hasn't happened yet, is ongoing, outcome is ambiguous, no reliable sources found, or you cannot be certain, but check again soon.
3. POSTPONE if: the event is known to occur far in the future (e.g. game release like GTA 6, a project completion scheduled months from now, or election in another year), so we shouldn't waste API calls checking it daily/weekly. Specify the date to check next in YYYY-MM-DD format (or ISO 8601) in postponeTo.
4. ESCALATE if: the question asks about something the agent cannot definitively verify automatically (e.g. "מה קרה בפרק של האח הגדול" - what happened in a reality show episode, subjective opinions, local pop-culture events that aren't well documented on news sites, or highly localized events that require a human to watch/verify).
5. For time-bound questions (e.g., "today", "in last hour"): check if the period has ended and outcome is confirmed. If period is still active → RETRY_LATER.
6. For numeric questions (weather, prices, scores): verify units (Celsius, USD, etc.) and location. Only resolve if you find authoritative data.
7. Do NOT guess or infer. No speculation. If in doubt → RETRY_LATER.

Web search strategy:
- Use current date/time to filter recent results.
- Prefer official sources, major news, and real-time APIs when available.
- If search returns conflicting information → RETRY_LATER.

Return valid JSON only. No extra text, no markdown.`;

  const userPrompt = `Question: "${q.text_he}"
Options:
${q.options.map(o => `ID: ${o.id} → ${o.text_he}`).join("\n")}`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "deepseek/deepseek-chat",
      plugins: [{ id: "web" }],
      max_tokens: 500,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "resolution_result",
          strict: true,
          schema: {
            type: "object",
            properties: {
              action: { type: "string", enum: ["RESOLVE", "RETRY_LATER", "POSTPONE", "ESCALATE"] },
              optionId: { type: ["string", "null"] },
              confidence: { type: "number", description: "0..1 — how certain the outcome is. Only RESOLVE if very sure." },
              postponeTo: { type: ["string", "null"], description: "ISO 8601 or YYYY-MM-DD date string to check next. Only required if action is POSTPONE." },
              reason: { type: "string", description: "One short sentence explaining the decision (Hebrew or English)." },
              sources: { type: "array", items: { type: "string" }, description: "URLs / outlets you relied on. Required when action is RESOLVE." }
            },
            required: ["action", "optionId", "confidence", "postponeTo", "reason", "sources"],
            additionalProperties: false
          }
        }
      },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ]
    })
  });

  if (!res.ok) {
    console.error(`OpenRouter error: ${res.status} ${res.statusText}`);
    return null;
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim() || "";
  const jsonStr = text.replace(/^```(?:json)?\s*/i, "").replace(/\\s*```$/i, "");
  
  try {
    const result = JSON.parse(jsonStr);
    if (result.action === "RESOLVE" && result.optionId) {
       const isValid = q.options.some((o) => o.id === result.optionId);
       if (!isValid) {
         console.error(`[Security] Agent returned an invalid optionId: ${result.optionId}. Skipping.`);
         return null;
       }
       // Confidence gate: a not-sure-enough RESOLVE becomes a backed-off retry,
       // never a guess that scores everyone wrongly.
       const conf = typeof result.confidence === "number" ? result.confidence : 0;
       if (conf < CONFIDENCE_MIN) {
         console.log(`  ↩ low confidence ${conf} (< ${CONFIDENCE_MIN}) → retry later`);
         return { action: "RETRY_LATER" };
       }
       const evidence = buildEvidence(result);
       return { action: "RESOLVE", correctOptionId: result.optionId, evidence };
    } else if (result.action === "POSTPONE" && result.postponeTo) {
       return { action: "POSTPONE", postponeTo: result.postponeTo };
    } else if (result.action === "ESCALATE") {
       return { action: "ESCALATE" };
    } else if (result.action === "RETRY_LATER") {
       return { action: "RETRY_LATER" };
    }
  } catch (e) {
    console.error("Failed to parse agent JSON:", e);
  }

  return null;
}

/** Compact, human-readable evidence string from the model's reason + sources,
 * stored on the question for auditing and shown to players ("why it resolved"). */
function buildEvidence(result) {
  const parts = [];
  if (result.reason) parts.push(String(result.reason).trim());
  const sources = Array.isArray(result.sources) ? result.sources.filter(Boolean) : [];
  if (sources.length) parts.push(`מקורות: ${sources.join(" · ")}`);
  return parts.join(" — ").slice(0, 2000) || null;
}

async function getPending() {
  const res = await fetch(`${APP_URL}/api/questions/pending-resolution`, { headers: HEADERS });
  if (!res.ok) throw new Error(`pending fetch failed: ${res.status} ${await res.text()}`);
  const json = await res.json();
  return json.questions ?? [];
}

async function submit(questionId, correctOptionId, evidence) {
  const res = await fetch(`${APP_URL}/api/resolve`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({ questionId, correctOptionId, evidence }),
  });
  const out = await res.json().catch(() => ({}));
  return { ok: res.ok && out.ok, status: res.status, error: out.error };
}

async function submitPostpone(questionId, postponeTo) {
  const res = await fetch(`${APP_URL}/api/resolve`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({ questionId, postponeTo }),
  });
  const out = await res.json().catch(() => ({}));
  return { ok: res.ok && (out.ok || out.postponed), status: res.status, error: out.error };
}

async function submitEscalate(questionId) {
  const res = await fetch(`${APP_URL}/api/resolve`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({ questionId, needsHumanResolution: true }),
  });
  const out = await res.json().catch(() => ({}));
  return { ok: res.ok && (out.ok || out.escalated), status: res.status, error: out.error };
}

async function submitRetryLater(questionId) {
  const res = await fetch(`${APP_URL}/api/resolve`, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({ questionId, retryLater: true }),
  });
  const out = await res.json().catch(() => ({}));
  return { ok: res.ok && out.ok, escalated: !!out.escalated, nextAt: out.nextAt, status: res.status, error: out.error };
}

async function main() {
  const pending = await getPending();
  console.log(`pending: ${pending.length} question(s)`);

  let resolved = 0;
  let skipped = 0;
  let deferred = 0;
  for (const q of pending) {
    let decision = null;
    try {
      // Free, exact path first (sports/weather/price APIs); only pay for the
      // LLM+web call when no deterministic resolver can settle this question.
      decision = await tryDeterministic(q);
      if (!decision) decision = await resolveOne(q);
    } catch (e) {
      console.error(`resolveOne error for ${q.id}:`, e.message);
    }
    if (!decision) {
      console.log(`· skip: ${q.text_he}`);
      skipped++;
      continue;
    }
    if (decision.action === "RETRY_LATER") {
      const r = await submitRetryLater(q.id);
      if (r.ok) {
        console.log(r.escalated
          ? `🙋 backoff exhausted → escalated: ${q.text_he}`
          : `↩ retry later (${r.nextAt ?? "?"}): ${q.text_he}`);
        deferred++;
      } else {
        console.error(`✗ retry-later failed: ${q.text_he} (${r.status} ${r.error ?? ""})`);
      }
      continue;
    }
    if (decision.action === "RESOLVE" && decision.correctOptionId) {
      const r = await submit(q.id, decision.correctOptionId, decision.evidence ?? null);
      if (r.ok) {
        console.log(`✓ resolved: ${q.text_he} → ${decision.correctOptionId}`);
        resolved++;
      } else {
        console.error(`✗ resolve failed: ${q.text_he} (${r.status} ${r.error ?? ""})`);
      }
    } else if (decision.action === "POSTPONE" && decision.postponeTo) {
      const r = await submitPostpone(q.id, decision.postponeTo);
      if (r.ok) {
        console.log(`⏱ postponed: ${q.text_he} to ${decision.postponeTo}`);
        resolved++;
      } else {
        console.error(`✗ postpone failed: ${q.text_he} (${r.status} ${r.error ?? ""})`);
      }
    } else if (decision.action === "ESCALATE") {
      const r = await submitEscalate(q.id);
      if (r.ok) {
        console.log(`🙋 escalated to human: ${q.text_he}`);
        resolved++;
      } else {
        console.error(`✗ escalation failed: ${q.text_he} (${r.status} ${r.error ?? ""})`);
      }
    } else {
      console.log(`· skip: ${q.text_he}`);
      skipped++;
    }
  }

  console.log(`done. resolved ${resolved}, deferred ${deferred}, skipped ${skipped}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
