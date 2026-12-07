import { fetchJson, compare, pickYesNo } from "./util.mjs";

// FX-rate resolver — frankfurter.app (ECB data, free, NO API key). Resolves binary
// yes/no exchange-rate questions ("שער הדולר יעבור 3.75 ₪ עד סוף השבוע?") from
// structured resolution_meta:
//   { type:"fx", base:"USD", quote:"ILS", op:">"|">="|"<"|"<="|"=="|"!=",
//     value:number, date?:"YYYY-MM-DD" }
// date omitted/future → latest rate; past date → that day's published rate.
// Returns RESOLVE, or null to fall through to the LLM.

export async function fxResolver(q) {
  const m = q.resolution_meta;
  if (!m || m.type !== "fx" || !m.base || !m.quote || m.op == null || m.value == null) return null;
  const base = String(m.base).toUpperCase();
  const quote = String(m.quote).toUpperCase();
  const date = m.date ? String(m.date).slice(0, 10) : null;
  const today = new Date().toISOString().slice(0, 10);

  // frankfurter: /latest or /<date>, both ?from=BASE&to=QUOTE
  const path = date && date < today ? date : "latest";
  const data = await fetchJson(`https://api.frankfurter.app/${path}?from=${base}&to=${quote}`);
  const rate = data?.rates?.[quote];
  if (rate == null) return null;

  const outcome = compare(rate, m.op, m.value);
  const opt = pickYesNo(q.options, outcome);
  if (!opt) return null;
  return {
    action: "RESOLVE",
    correctOptionId: opt.id,
    evidence: `frankfurter.app · ${base}/${quote} ${data.date ?? path}: ${rate} (${m.op}${m.value} → ${outcome ? "כן" : "לא"})`,
  };
}
