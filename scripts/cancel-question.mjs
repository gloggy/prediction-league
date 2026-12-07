// One-off: cancel the illogical FX market question and REFUND its traders,
// mirroring lib/data.ts cancelQuestion + refundMarketTrades exactly (sum
// cost+fee per user → adjust_coins). Prints everything it does. Read-only unless
// --apply is passed.
//   node scripts/cancel-question.mjs            # show what it would do
//   node scripts/cancel-question.mjs --apply    # do it
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const env = {};
for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const fxRes = await fetch("https://api.frankfurter.app/latest?from=USD&to=ILS").then((r) => r.json()).catch(() => null);
const usdIls = fxRes?.rates?.ILS;
const [{ data: questions }, { data: cats }] = await Promise.all([
  sb.from("questions").select("*"), sb.from("categories").select("*"),
]);
const catById = new Map((cats ?? []).map((c) => [c.id, c]));
const isFx = (c) => /דולר|שקל|מטבע|forex|currency|fx|שער/.test(`${c?.name_he ?? ""} ${c?.slug ?? ""}`.toLowerCase());

// The flagged question: an OPEN FX market question whose text threshold is far
// (>5%) from the current rate. Require exactly one match (else abort).
const targets = (questions ?? []).filter((q) => {
  if (!q.is_market || q.status !== "open" || !isFx(catById.get(q.category_id))) return false;
  const nums = (q.text_he.match(/\d+(?:[.,]\d+)?/g) || []).map((s) => Number(s.replace(",", "."))).filter((n) => n > 1 && n < 10);
  return nums.length && usdIls && Math.min(...nums.map((n) => Math.abs(n - usdIls) / usdIls)) > 0.05;
});

if (targets.length !== 1) {
  console.log(`Expected exactly 1 target, found ${targets.length}. Aborting (no changes).`);
  targets.forEach((q) => console.log(`  ${q.id} · "${q.text_he}"`));
  process.exit(targets.length === 0 ? 0 : 1);
}

const q = targets[0];
const { data: trades } = await sb.from("market_trades").select("user_id, cost, fee").eq("question_id", q.id);
const byUser = new Map();
for (const t of trades ?? []) if (t.user_id) byUser.set(t.user_id, (byUser.get(t.user_id) ?? 0) + t.cost + t.fee);

console.log(`Target: "${q.text_he}"  (id ${q.id}, current USD/ILS ${usdIls})`);
console.log(`Trades: ${trades?.length ?? 0}. Refunds (cost+fee) per user:`);
for (const [uid, paid] of byUser) console.log(`  ${uid}: +${Math.round(paid)} צ׳קלים`);

if (!APPLY) { console.log("\n(dry run — pass --apply to cancel + refund)"); process.exit(0); }

// Atomic claim, then refund (exactly as cancelQuestion → refundMarketTrades).
const claim = await sb.from("questions").update({ status: "cancelled" })
  .eq("id", q.id).neq("status", "resolved").neq("status", "cancelled").select("id");
if (!claim.data || claim.data.length === 0) { console.log("Already resolved/cancelled — nothing to do."); process.exit(0); }

for (const [uid, paid] of byUser) {
  if (paid <= 0) continue;
  const { error } = await sb.rpc("adjust_coins", { p_user: uid, p_delta: paid });
  if (error) { // fallback: read-modify-write (matches lib/data.ts adjustCoins)
    const { data } = await sb.from("users").select("coins").eq("id", uid).maybeSingle();
    if (data) await sb.from("users").update({ coins: data.coins + paid }).eq("id", uid);
  }
  console.log(`  refunded ${uid}: +${Math.round(paid)}`);
}
console.log(`\n✓ cancelled + refunded "${q.text_he}".`);
