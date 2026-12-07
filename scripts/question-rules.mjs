// Shared "good question" rules for both the daily bot and the admin generator:
// the OpenRouter output schema, the hardened prompt, and the validators that gate
// every candidate (grounded thresholds, genuine uncertainty, sane timing).

const DAY = 86_400_000;
export const UNCERTAINTY_MIN = 0.2;
export const UNCERTAINTY_MAX = 0.8;
const FX_TOL = 0.06; // threshold must sit within ±6% of the live FX rate
const CRYPTO_TOL = 0.35; // ±35% for crypto

// One candidate question the model returns.
export const GEN_SCHEMA = {
  type: "json_schema",
  json_schema: {
    name: "generated_questions",
    strict: true,
    schema: {
      type: "object",
      properties: {
        questions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              text_he: { type: "string" },
              options: { type: "array", items: { type: "string" } },
              opens_at: { type: "string" },
              closes_at: { type: "string" },
              resolves_at: { type: "string" },
              estimatedYesProbability: { type: "number", description: "0..1 — chance the FIRST option is the outcome. Aim 0.3–0.7." },
              resolution_meta: { type: "string", description: "JSON string for fx/crypto/weather yes-no questions, else \"\"" },
            },
            required: ["text_he", "options", "opens_at", "closes_at", "resolves_at", "estimatedYesProbability", "resolution_meta"],
            additionalProperties: false,
          },
        },
      },
      required: ["questions"],
      additionalProperties: false,
    },
  },
};

export function buildMessages({ categoryName, factsText, count, avoid, nowHe }) {
  const avoidBlock = avoid && avoid.length
    ? `\nDo NOT repeat (or closely paraphrase) any of these existing questions:\n${avoid.slice(0, 25).map((t) => `- "${t}"`).join("\n")}\n`
    : "";
  const system =
    "You are an expert creator of prediction questions for an Israeli social prediction game. " +
    "Every question is in engaging, natural Hebrew and must be settle-able from public facts.";
  const user = `Generate exactly ${count} prediction questions in the category "${categoryName}".
Current date/time in Israel: ${nowHe}
${factsText ? `\n${factsText}\n` : ""}${avoidBlock}
RULES — a good question:
1. Is about a REAL, specific, UPCOMING event or value (a real match/fixture, a real rate/price by a real date). Never vague or invented.
2. Is genuinely UNCERTAIN — the first option's true chance is ~30–70%. Never ask something whose answer is obvious. Return your honest estimatedYesProbability for the first option.
3. Numeric thresholds MUST sit near the current real value given above (so the outcome is a coin-flip), not a round number detached from reality.
4. Phrasing: exciting, native Hebrew (e.g. "האם הביטקוין ישבור את רף ה-$70,000 עד סוף השבוע?"). Options are 2–4 short Hebrew answers; for yes/no use exactly "כן" and "לא" (כן first).
5. TIMING (Israel time, format EXACTLY YYYY-MM-DDTHH:MM):
   - opens_at = now.
   - closes_at = strictly BEFORE the event, and in the future.
   - resolves_at = shortly AFTER the event (sports: ~90–120 min after kickoff). Never default to 05:00/10:00.
   - The dates MUST match the wording: "היום"→within a day, "השבוע"/"בסוף השבוע"→within a week, "החודש"→within the month.
6. resolution_meta: USUALLY "". ONLY for a yes/no question about FX, crypto price, or weather, set it to a compact JSON string of the exact measurable condition for the "כן" answer:
   - fx: {"type":"fx","base":"USD","quote":"ILS","op":">"|"<"|">="|"<=","value":<number>,"date":"YYYY-MM-DD"}
   - crypto: {"type":"crypto_price","coin":"bitcoin","currency":"usd","op":">"|"<","value":<number>,"date":"YYYY-MM-DD"}
   - weather: {"type":"weather","location":"Tel Aviv","date":"YYYY-MM-DD","metric":"precipitation"|"temp_max"|"temp_min","op":">"|"<","value":<number>}

Return valid JSON per the schema.`;
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

// ---- validators ------------------------------------------------------------

const DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const parseDt = (s) => (typeof s === "string" && DT_RE.test(s) ? Date.parse(s) : NaN);
const fmtDt = (ms) => new Date(ms).toISOString().slice(0, 16);

export function parseMeta(raw) {
  if (raw && typeof raw === "object") return raw.type ? raw : null;
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const m = JSON.parse(raw);
    return m && typeof m === "object" && typeof m.type === "string" ? m : null;
  } catch {
    return null;
  }
}

// Detected horizon (max ms from open to resolve) implied by the wording, or null.
function impliedHorizon(text) {
  const t = text || "";
  if (/היום|הערב|הלילה|today|tonight/.test(t)) return 1.6 * DAY;
  if (/השבוע|סוף השבוע|this week|בשבוע הקרוב/.test(t)) return 8 * DAY;
  if (/החודש|בחודש|this month|עד סוף החודש/.test(t)) return 35 * DAY;
  return null;
}

/** Order + future + horizon. Auto-fixes trivial slips; returns the (possibly
 * corrected) question, or a drop reason. */
export function validateTiming(q, nowMs = Date.now()) {
  let o = parseDt(q.opens_at), c = parseDt(q.closes_at), r = parseDt(q.resolves_at);
  if ([o, c, r].some(Number.isNaN)) return { ok: false, reason: "bad_date_format" };
  if (o > nowMs) o = nowMs;                       // opens in the future → open now
  if (r < c) r = c + 2 * 3_600_000;               // resolve before close → +2h
  if (!(o < c)) return { ok: false, reason: "closes_not_after_open" };
  if (c <= nowMs) return { ok: false, reason: "closes_in_past" };
  const horizon = impliedHorizon(q.text_he);
  if (horizon != null && r - o > horizon * 1.5) return { ok: false, reason: "horizon_mismatch" };
  return { ok: true, q: { ...q, opens_at: fmtDt(o), closes_at: fmtDt(c), resolves_at: fmtDt(r) } };
}

export function validateUncertainty(q) {
  const opts = (q.options || []).map((s) => (s || "").trim()).filter(Boolean);
  if (opts.length < 2) return { ok: false, reason: "too_few_options" };
  if ((q.text_he || "").trim().length < 8) return { ok: false, reason: "text_too_short" };
  const p = Number(q.estimatedYesProbability);
  if (Number.isNaN(p)) return { ok: true };       // model gave none → don't block
  if (p < UNCERTAINTY_MIN || p > UNCERTAINTY_MAX) return { ok: false, reason: `too_certain(${p})` };
  return { ok: true };
}

/** When a numeric meta + a live grounded value exist, the threshold must be a
 * plausible move away — kills "USD < 3.60" when it's really 3.71. */
export function validateThreshold(q, values) {
  const m = parseMeta(q.resolution_meta);
  if (!m || values == null || typeof m.value !== "number") return { ok: true };
  let current = null, tol = 0;
  if (m.type === "fx" && values.usdIls != null) { current = values.usdIls; tol = FX_TOL; }
  else if (m.type === "crypto_price" && values.btc != null && /bitcoin|btc/i.test(m.coin || "")) { current = values.btc; tol = CRYPTO_TOL; }
  else if (m.type === "crypto_price" && values.eth != null && /ethereum|eth/i.test(m.coin || "")) { current = values.eth; tol = CRYPTO_TOL; }
  if (current == null) return { ok: true };
  const drift = Math.abs(m.value - current) / current;
  return drift <= tol ? { ok: true } : { ok: false, reason: `threshold_unrealistic(${m.value} vs ${current})` };
}

/** Run the whole gate. Returns { ok, reason, q (corrected), score, prob }.
 * score ranks passing candidates by how close to a coin-flip they are. */
export function gradeCandidate(q, { nowMs = Date.now(), values = null } = {}) {
  const t = validateTiming(q, nowMs);
  if (!t.ok) return { ok: false, reason: t.reason };
  const fixed = t.q;
  const u = validateUncertainty(fixed);
  if (!u.ok) return { ok: false, reason: u.reason };
  const th = validateThreshold(fixed, values);
  if (!th.ok) return { ok: false, reason: th.reason };
  const p = Number(fixed.estimatedYesProbability);
  const score = Number.isNaN(p) ? 0 : 1 - Math.abs(0.5 - p);
  return { ok: true, q: fixed, score, prob: Number.isNaN(p) ? null : p };
}
