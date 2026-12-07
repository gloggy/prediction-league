// Shared helpers for the deterministic resolvers.

/** Fetch JSON with a timeout; returns null on any error/non-200 (callers treat
 * null as "can't decide yet" and fall through to the LLM). */
export async function fetchJson(url, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": "amarti-lachem-resolver" } });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Evaluate `actual <op> target`. Returns a boolean, or null if either side
 * isn't a number / the op is unknown. */
export function compare(actual, op, target) {
  const a = Number(actual), b = Number(target);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  switch (op) {
    case ">": return a > b;
    case ">=": return a >= b;
    case "<": return a < b;
    case "<=": return a <= b;
    case "==": case "=": return a === b;
    case "!=": return a !== b;
    default: return null;
  }
}

const YES = ["כן", "yes", "true", "אמת", "חיובי"];
const NO = ["לא", "no", "false", "שלילי", "שקר"];
const norm = (s) => (s || "").trim().toLowerCase().replace(/[^֐-׾ a-z0-9]/g, "");

/** Map a boolean outcome to the matching yes/no option. Returns the option, or
 * null when the question isn't a clean binary (one yes-option AND one no-option)
 * — in which case the caller falls back to the LLM rather than guess. */
export function pickYesNo(options, outcome) {
  if (outcome == null || !Array.isArray(options)) return null;
  const want = outcome ? YES : NO;
  const other = outcome ? NO : YES;
  const hits = (words) => (o) => words.some((w) => { const n = norm(o.text_he); return n === w || n.startsWith(w + " "); });
  const match = options.find(hits(want));
  const hasOpposite = options.some(hits(other));
  if (!match || !hasOpposite) return null; // not a real yes/no question
  return match;
}
