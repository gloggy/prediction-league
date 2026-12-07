// Spread this week's World Cup match questions into a SAME-DAY daily drip: each
// marquee match opens on its own match day (~09:00 Israel) and closes before
// kickoff that evening — one fresh same-day question per day instead of a 5-day
// pile. Implements "every daily question is asked only on its day" + keeps the
// board un-overwhelming. Markets (FX/S&P) stay weekly (untouched).
//   node scripts/drip.mjs [--apply]
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const YN = [{ id: "a", text_he: "כן" }, { id: "b", text_he: "לא" }];
const MUNDIAL = 8;

// Reschedule already-created match questions → open on match day (same-day window).
// opens_at future ⇒ status back to 'draft'; tickStatuses() opens it on the day.
const RESCHEDULE = [
  { id: "73a47875-e14e-41ca-a4f5-b1b9a1275f50", o: "2026-06-23T06:00:00.000Z", c: "2026-06-23T19:30:00.000Z", r: "2026-06-24T00:00:00.000Z" }, // England–Ghana (Tue)
  { id: "e0b858df-0bb5-4aa8-bf25-89e86358a9b6", o: "2026-06-25T06:00:00.000Z", c: "2026-06-25T22:30:00.000Z", r: "2026-06-26T02:30:00.000Z" }, // Japan–Sweden (Thu)
  { id: "e863a7e3-1d2f-40c4-969b-fa1c5f2349e4", o: "2026-06-26T06:00:00.000Z", c: "2026-06-26T18:30:00.000Z", r: "2026-06-26T22:30:00.000Z" }, // France–Norway (Fri)
];

// Drop the duplicate same-day matches (keep ONE marquee per day → not overwhelming).
const CANCEL = [
  "a5216b8f-1cbc-4c0a-b004-b6ecebaabb6a", // USA–Türkiye  (2nd on Thu)
  "51c41759-8087-4c4a-a93e-6493b786d112", // Spain–Uruguay (2nd on Fri)
];

// Add same-day questions for the days that lack one (Mon, Wed).
const ADD = [
  { text: "האם נבחרת ארגנטינה (מסי) תנצח את אוסטריה במשחק שלהן (שני, 22.6)?",
    o: "2026-06-22T06:00:00.000Z", c: "2026-06-22T16:30:00.000Z", r: "2026-06-23T00:00:00.000Z" }, // KO 17:00Z
  { text: "האם נבחרת קנדה (מהמארחות) תנצח את שווייץ במשחק שלהן (רביעי, 24.6)?",
    o: "2026-06-24T06:00:00.000Z", c: "2026-06-24T18:30:00.000Z", r: "2026-06-24T23:30:00.000Z" }, // KO 19:00Z
];

async function row(id) { const { data } = await sb.from("questions").select("text_he,status").eq("id", id).single(); return data; }

console.log("=== RESCHEDULE → same-day match-day windows (status→draft) ===");
for (const x of RESCHEDULE) {
  const q = await row(x.id);
  console.log(`  ${q?.text_he?.slice(0, 50)}\n      open ${x.o} → close ${x.c}`);
  if (!APPLY) continue;
  const { error } = await sb.from("questions").update({ opens_at: x.o, closes_at: x.c, resolves_at: x.r, status: "draft" })
    .eq("id", x.id).neq("status", "resolved").neq("status", "cancelled");
  console.log(`      ${error ? "ERR " + error.message : "rescheduled ✓"}`);
}

console.log("\n=== CANCEL duplicate same-day matches ===");
for (const id of CANCEL) {
  const q = await row(id);
  console.log(`  ✗ ${q?.text_he?.slice(0, 50)} [${q?.status}]`);
  if (!APPLY) continue;
  const { data } = await sb.from("questions").update({ status: "cancelled" })
    .eq("id", id).neq("status", "resolved").neq("status", "cancelled").select("id");
  console.log(`      ${data?.length ? "cancelled ✓" : "no-op"}`);
}

console.log("\n=== ADD same-day matches (Mon, Wed) as drafts ===");
for (const a of ADD) {
  console.log(`  + ${a.text}\n      open ${a.o} → close ${a.c}`);
  if (!APPLY) continue;
  const q = {
    id: crypto.randomUUID(), text_he: a.text, category_id: MUNDIAL, options: YN,
    opens_at: a.o, closes_at: a.c, resolves_at: a.r, correct_option_id: null,
    status: "draft", created_at: new Date().toISOString(), is_market: false,
    resolution: "external", resolve_rules: "כן אם הנבחרת הראשונה מנצחת ב-90 הדקות. תיקו או הפסד = לא.", resolution_meta: null,
  };
  let { error } = await sb.from("questions").insert(q);
  if (error) { const { resolution_meta: _m, ...r1 } = q; ({ error } = await sb.from("questions").insert(r1)); }
  console.log(`      ${error ? "ERR " + error.message : "created ✓ (draft)"}`);
}

console.log(`\n${APPLY ? "✓ APPLIED" : "(dry run — add --apply)"}`);
