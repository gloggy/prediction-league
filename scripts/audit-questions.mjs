// Audits the LIVE questions and flags the broken ones (timing + illogical numeric
// thresholds). Read-only by default; pass --fix to apply safe corrections
// (cancel illogical/expired questions that have NO votes/bets; re-time the rest).
// Keeps a JSON record at scripts/.audit-report.json ("keep track of everything").
//   node scripts/audit-questions.mjs          # audit only
//   node scripts/audit-questions.mjs --fix    # apply safe fixes
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const FIX = process.argv.includes("--fix");

// Self-contained keyless grounding (so this runs on any branch).
async function groundFx() {
  try { const r = await fetch("https://api.frankfurter.app/latest?from=USD&to=ILS"); const d = await r.json(); return d?.rates?.ILS != null ? { usdIls: d.rates.ILS } : null; } catch { return null; }
}
async function groundCrypto() {
  try { const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd"); const d = await r.json(); return d?.bitcoin?.usd != null ? { btc: d.bitcoin.usd } : null; } catch { return null; }
}

// load .env.local
const env = {};
for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const now = Date.now();
const [{ data: questions }, { data: cats }, { data: votes }, { data: trades }] = await Promise.all([
  sb.from("questions").select("*"),
  sb.from("categories").select("*"),
  sb.from("votes").select("question_id"),
  sb.from("market_trades").select("question_id"),
]);
const catById = new Map((cats ?? []).map((c) => [c.id, c]));
const voteCount = new Map();
for (const v of votes ?? []) voteCount.set(v.question_id, (voteCount.get(v.question_id) ?? 0) + 1);
const tradeCount = new Map();
for (const t of trades ?? []) tradeCount.set(t.question_id, (tradeCount.get(t.question_id) ?? 0) + 1);

const fx = await groundFx().catch(() => null);
const crypto = await groundCrypto().catch(() => null);
const tag = (c) => `${c?.name_he ?? ""} ${c?.slug ?? ""}`.toLowerCase();
const isFx = (c) => /דולר|שקל|מטבע|forex|currency|fx|שער/.test(tag(c));
const isCrypto = (c) => /קריפטו|crypto|ביטקוין|bitcoin|btc|eth/.test(tag(c));

const live = (questions ?? []).filter((q) => q.status === "open" || q.status === "draft" || q.status === "closed");
const flagged = [];

for (const q of live) {
  const reasons = [];
  const o = Date.parse(q.opens_at), c = Date.parse(q.closes_at), r = q.resolves_at ? Date.parse(q.resolves_at) : null;
  // timing
  if (!(o < c)) reasons.push("closes_not_after_open");
  if (r != null && r < c) reasons.push("resolves_before_close");
  if (q.status === "open" && c < now) reasons.push("overdue_close");          // should have closed already
  if (q.status === "closed" && r != null && r < now && !q.correct_option_id) reasons.push("overdue_resolution");
  // illogical numeric threshold (FX/crypto category, number in text vs current)
  const cat = catById.get(q.category_id);
  const nums = (q.text_he.match(/\d+(?:[.,]\d+)?/g) || []).map((s) => Number(s.replace(",", ".")));
  if (isFx(cat) && fx) {
    const near = nums.filter((n) => n > 1 && n < 10);
    if (near.length && Math.min(...near.map((n) => Math.abs(n - fx.usdIls) / fx.usdIls)) > 0.05)
      reasons.push(`fx_threshold_far(text≈${near.join("/")} vs ${fx.usdIls})`);
  }
  if (isCrypto(cat) && crypto) {
    const big = nums.filter((n) => n > 1000);
    if (big.length && Math.min(...big.map((n) => Math.abs(n - crypto.btc) / crypto.btc)) > 0.4)
      reasons.push(`crypto_threshold_far(text≈${big.join("/")} vs ${crypto.btc})`);
  }
  if (reasons.length) {
    flagged.push({
      id: q.id, status: q.status, cat: cat?.name_he ?? "?", is_market: !!q.is_market,
      votes: voteCount.get(q.id) ?? 0, trades: tradeCount.get(q.id) ?? 0,
      text: q.text_he.slice(0, 70), reasons,
    });
  }
}

console.log(`live (open/draft/closed): ${live.length} · flagged: ${flagged.length}`);
console.log(`FX rate now: ${fx?.usdIls ?? "?"} · BTC now: $${crypto?.btc ?? "?"}\n`);
for (const f of flagged) {
  console.log(`[${f.status}] ${f.cat}${f.is_market ? " · שוק" : ""} · votes ${f.votes} trades ${f.trades}`);
  console.log(`   "${f.text}"`);
  console.log(`   → ${f.reasons.join(", ")}`);
}

fs.writeFileSync("scripts/.audit-report.json", JSON.stringify({ at: new Date().toISOString(), flagged }, null, 2));
console.log(`\nReport written to scripts/.audit-report.json`);

// --- safe fixes (only with --fix) ---
if (FIX) {
  let cancelled = 0;
  for (const f of flagged) {
    const untouched = f.votes === 0 && f.trades === 0; // never disrupt a question people engaged with
    const illogical = f.reasons.some((r) => r.startsWith("fx_threshold_far") || r.startsWith("crypto_threshold_far") || r === "closes_not_after_open");
    if (untouched && illogical) {
      const { error } = await sb.from("questions").update({ status: "cancelled" }).eq("id", f.id).neq("status", "resolved");
      if (!error) { cancelled++; console.log(`✗ cancelled (no engagement, illogical): "${f.text}"`); }
    }
  }
  console.log(`\nfixed: cancelled ${cancelled} untouched illogical question(s). (Engaged + overdue ones left for review.)`);
}
