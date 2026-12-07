// Read-only dump of every question for manual auditing. Prints id, category,
// status, text, options, timing, and engagement so I can eyeball logic/relevance.
//   node scripts/list-questions.mjs [open|all]
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const MODE = process.argv[2] || "open"; // "open" = active only, "all" = everything
const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const [{ data: qs }, { data: cats }, { data: opts }, { data: votes }, { data: trades }] = await Promise.all([
  sb.from("questions").select("*"),
  sb.from("categories").select("*"),
  sb.from("question_options").select("*"),
  sb.from("votes").select("question_id"),
  sb.from("market_trades").select("question_id"),
]);
const catById = new Map((cats ?? []).map((c) => [c.id, c]));
const optsByQ = new Map();
for (const o of opts ?? []) { (optsByQ.get(o.question_id) ?? optsByQ.set(o.question_id, []).get(o.question_id)).push(o); }
const voteCount = {}; for (const v of votes ?? []) voteCount[v.question_id] = (voteCount[v.question_id] || 0) + 1;
const tradeCount = {}; for (const t of trades ?? []) tradeCount[t.question_id] = (tradeCount[t.question_id] || 0) + 1;

const fmt = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace("T", " ") : "—");
let list = (qs ?? []).slice().sort((a, b) => String(a.category_id ?? "").localeCompare(String(b.category_id ?? "")));
if (MODE === "open") list = list.filter((q) => q.status !== "cancelled" && q.status !== "resolved");

console.log(`# ${list.length} questions (mode=${MODE})  —  now=${new Date().toISOString().slice(0, 16)}\n`);
for (const q of list) {
  const o = (optsByQ.get(q.id) ?? []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).map((x) => x.text_he).join(" / ");
  const eng = `${voteCount[q.id] || 0}v ${tradeCount[q.id] || 0}t`;
  console.log(`[${catById.get(q.category_id)?.name_he || "?"}] ${q.status}${q.is_market ? " 📈" : ""}  (${eng})`);
  console.log(`  id=${q.id}`);
  console.log(`  Q: ${q.text_he}`);
  console.log(`  opt: ${o}`);
  console.log(`  open ${fmt(q.opens_at)} → close ${fmt(q.closes_at)} → resolve ${fmt(q.resolves_at)}`);
  if (q.resolution_meta) console.log(`  meta: ${JSON.stringify(q.resolution_meta)}`);
  console.log("");
}
