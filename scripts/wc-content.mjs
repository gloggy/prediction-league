// Fix "no questions in sports categories": the daily-drip put every World Cup
// match into a draft that only opens on its match day, leaving /today empty for
// sports leagues. Now that the horizon is urgency-based (closes-soon = "להיום"),
// we OPEN this week's matches immediately (they sit in "השבוע" and graduate to
// "להיום" on their day) and add a few broader weekly WC questions for richness.
//   node scripts/wc-content.mjs [--apply]
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const MUNDIAL = 8;
const YN = [{ id: "a", text_he: "כן" }, { id: "b", text_he: "לא" }];
const nowIso = new Date().toISOString();

// 1) Open this week's match drafts now (keep their match-day close/resolve).
const { data: drafts } = await sb.from("questions").select("id,text_he,closes_at")
  .eq("category_id", MUNDIAL).eq("status", "draft").eq("is_market", false);
console.log(`=== OPEN ${drafts?.length || 0} World Cup match draft(s) now ===`);
for (const q of drafts ?? []) {
  console.log(`  ▶ ${q.text_he.slice(0, 50)}  (closes ${q.closes_at?.slice(0, 10)})`);
  if (!APPLY) continue;
  const { error } = await sb.from("questions").update({ opens_at: nowIso, status: "open" })
    .eq("id", q.id).eq("status", "draft");
  console.log(`      ${error ? "ERR " + error.message : "opened ✓"}`);
}

// 2) Add broader weekly WC questions (open now, close at group-stage end 27.6).
const ADD = [
  { text: "האם ארגנטינה תסיים ראשונה בבית שלה במונדיאל?", c: "2026-06-27T20:00:00.000Z", r: "2026-06-28T06:00:00.000Z" },
  { text: "האם ברזיל תעפיל לשמינית הגמר במונדיאל 2026?", c: "2026-06-27T20:00:00.000Z", r: "2026-06-28T06:00:00.000Z" },
  { text: "האם נבחרת יפן תעפיל לשמינית הגמר במונדיאל 2026?", c: "2026-06-27T20:00:00.000Z", r: "2026-06-28T06:00:00.000Z" },
];
console.log(`\n=== ADD ${ADD.length} weekly WC questions (open now) ===`);
const { data: existing } = await sb.from("questions").select("text_he").eq("category_id", MUNDIAL).neq("status", "cancelled");
const open = new Set((existing ?? []).map((q) => q.text_he.trim()));
for (const a of ADD) {
  if (open.has(a.text.trim())) { console.log(`  ~ skip (exists): ${a.text}`); continue; }
  console.log(`  + ${a.text}  (close ${a.c.slice(0, 10)})`);
  if (!APPLY) continue;
  const q = {
    id: crypto.randomUUID(), text_he: a.text, category_id: MUNDIAL, options: YN,
    opens_at: nowIso, closes_at: a.c, resolves_at: a.r, correct_option_id: null,
    status: "open", created_at: nowIso, is_market: false, resolution: "external",
    resolve_rules: "כן/לא לפי התוצאה בפועל בתום שלב הבתים.", resolution_meta: null,
  };
  let { error } = await sb.from("questions").insert(q);
  if (error) { const { resolution_meta: _m, ...r1 } = q; ({ error } = await sb.from("questions").insert(r1)); }
  console.log(`      ${error ? "ERR " + error.message : "created ✓"}`);
}
console.log(`\n${APPLY ? "✓ APPLIED" : "(dry run — add --apply)"}`);
