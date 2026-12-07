// Cleans up STUCK questions the resolver can't settle: closed, past resolve time,
// still unresolved, and with ZERO engagement (no votes, no trades) — so cancelling
// them affects nobody. Questions WITH votes/trades are left for human resolution.
// Read-only unless --apply.   node scripts/cancel-stuck.mjs [--apply]
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const now = Date.now();
const [{ data: qs }, { data: cats }, { data: votes }, { data: trades }] = await Promise.all([
  sb.from("questions").select("*"), sb.from("categories").select("*"),
  sb.from("votes").select("question_id"), sb.from("market_trades").select("question_id"),
]);
const catById = new Map(cats.map((c) => [c.id, c]));
const hasVote = new Set((votes ?? []).map((v) => v.question_id));
const hasTrade = new Set((trades ?? []).map((t) => t.question_id));

const stuck = (qs ?? []).filter((q) =>
  q.status === "closed" && !q.correct_option_id && q.resolves_at && Date.parse(q.resolves_at) < now &&
  !hasVote.has(q.id) && !hasTrade.has(q.id));

console.log(`stuck + zero-engagement: ${stuck.length}\n`);
for (const q of stuck) console.log(`  [${catById.get(q.category_id)?.name_he}] "${q.text_he.slice(0, 60)}"`);

if (!APPLY) { console.log("\n(dry run — pass --apply to cancel these)"); process.exit(0); }

let n = 0;
for (const q of stuck) {
  const claim = await sb.from("questions").update({ status: "cancelled" })
    .eq("id", q.id).neq("status", "resolved").neq("status", "cancelled").select("id");
  if (claim.data?.length) { n++; console.log(`✗ cancelled: "${q.text_he.slice(0, 50)}"`); }
}
console.log(`\n✓ cancelled ${n} stuck zero-engagement question(s).`);
