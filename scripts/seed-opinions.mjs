// Seed self-resolving opinion polls (resolution="consensus", global/league_id=NULL)
// into the "מה הדיבור" tab across fun + currently-empty categories. Consensus
// polls auto-settle by crowd plurality on normal traffic (resolveDueConsensus
// Questions runs on every league/opinion read) — so they cost ZERO cron + ZERO
// tokens + ZERO maintenance. The reusable engine that keeps the app feeling alive.
// Re-run periodically (≈ twice a week); it skips polls whose text is already open.
//   node scripts/seed-opinions.mjs [--apply] [--days=4]
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const APPLY = process.argv.includes("--apply");
const DAYS = Number((process.argv.find((a) => a.startsWith("--days=")) || "--days=4").split("=")[1]) || 4;
const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const C = { this_or_that: 35, lifestyle: 7, movies: 29, tv: 30, transport: 34, weather: 3, ai: 33, hot: 57, food: 7,
  mundial: 8, nba: 1, israeli_football: 5, champions_league: 19, economy: 10, us_stocks: 23, news: 6 };
const opt = (...labels) => labels.map((t, i) => ({ id: "abcde"[i], text_he: t }));

// Curated evergreen debate bank — fun, opinionated, self-resolving by plurality.
const BANK = [
  { cat: C.this_or_that, text: "קפה או תה? ☕", o: opt("קפה", "תה") },
  { cat: C.this_or_that, text: "כלב או חתול? 🐶🐱", o: opt("כלב", "חתול") },
  { cat: C.this_or_that, text: "ים או בריכה? 🌊", o: opt("ים", "בריכה") },
  { cat: C.this_or_that, text: "פיצה או סושי? 🍕🍣", o: opt("פיצה", "סושי") },
  { cat: C.this_or_that, text: "קיץ או חורף? ☀️❄️", o: opt("קיץ", "חורף") },
  { cat: C.this_or_that, text: "חומוס: עם בשר או טבעוני? 🥙", o: opt("עם בשר", "טבעוני") },
  { cat: C.lifestyle, text: "מה עדיף — לקום מוקדם או לישון מאוחר?", o: opt("טיפוס בוקר 🌅", "חיית לילה 🌙") },
  { cat: C.lifestyle, text: "חופשה מושלמת: עיר תוססת או טבע שקט?", o: opt("עיר", "טבע") },
  { cat: C.lifestyle, text: "וואטסאפ או שיחת טלפון אמיתית?", o: opt("הודעה", "שיחה") },
  { cat: C.movies, text: "מה עדיף — סדרות או סרטים?", o: opt("סדרות", "סרטים") },
  { cat: C.movies, text: "מארוול או DC?", o: opt("מארוול", "DC") },
  { cat: C.tv, text: "ערב מול הטלוויזיה — ריאליטי או דרמה?", o: opt("ריאליטי", "דרמה") },
  { cat: C.transport, text: "לתל אביב בשעת עומס — רכבת או אוטובוס?", o: opt("רכבת 🚆", "אוטובוס 🚌") },
  { cat: C.ai, text: "בעוד 10 שנים — ה-AI יעזור לאנושות יותר משיזיק?", o: opt("יעזור", "יזיק") },
  { cat: C.ai, text: "סומכים על AI שייתן עצה אישית טובה?", o: opt("כן, בהחלט", "עדיין לא") },
  { cat: C.hot, text: "GTA 6 (יוצא 19.11) — יצדיק את כל ההייפ?", o: opt("בטוח 🔥", "יש ספק") },
  // Category-matched debates so each themed league gets ON-TOPIC opinion polls
  // (the "adjust opinion polls to the league's categories" fix). Sensitive
  // partisan politics is deliberately left out.
  { cat: C.mundial, text: "מי תרים את גביע המונדיאל 2026? 🏆", o: opt("ארגנטינה 🇦🇷", "צרפת 🇫🇷", "ברזיל 🇧🇷", "אחרת") },
  { cat: C.mundial, text: "השחקן הכי טוב במונדיאל עד כה?", o: opt("מסי", "אמבפה", "אחר") },
  { cat: C.nba, text: "ה-GOAT של ה-NBA?", o: opt("מייקל ג'ורדן 🐐", "לברון ג'יימס") },
  { cat: C.israeli_football, text: "הקבוצה הכי גדולה בכדורגל הישראלי?", o: opt("מכבי ת״א", "מכבי חיפה", "הפועל ב״ש", "בית״ר י-ם") },
  { cat: C.champions_league, text: "המעצמה הכי גדולה בכדורגל האירופי?", o: opt("ריאל מדריד", "מנצ'סטר סיטי", "באיירן", "ברצלונה") },
  { cat: C.economy, text: "הבורסה בת״א החודש — תעלה או תרד?", o: opt("תעלה 🐂", "תרד 🐻") },
  { cat: C.us_stocks, text: "וול סטריט החודש — שורי או דובי?", o: opt("שורי 🐂", "דובי 🐻") },
  { cat: C.news, text: "החדשות גורמות ליותר מדי לחץ בימינו?", o: opt("כן, צריך לנתק", "לא, חשוב להתעדכן") },
];

const nowIso = new Date().toISOString();
const closesIso = new Date(Date.now() + DAYS * 86_400_000).toISOString();

// Skip polls whose exact text is already open (so re-runs don't duplicate).
const { data: existing } = await sb.from("questions").select("text_he").eq("resolution", "consensus").neq("status", "cancelled").neq("status", "resolved");
const open = new Set((existing ?? []).map((q) => q.text_he.trim()));

console.log(`# seeding opinion polls — window ${DAYS}d, close ${closesIso.slice(0, 10)}\n`);
let made = 0;
for (const p of BANK) {
  if (open.has(p.text.trim())) { console.log(`  ~ skip (already open): ${p.text}`); continue; }
  console.log(`  + [cat ${p.cat}] ${p.text}  →  ${p.o.map((x) => x.text_he).join(" / ")}`);
  if (!APPLY) continue;
  const q = {
    id: crypto.randomUUID(), text_he: p.text.trim(), category_id: p.cat, options: p.o,
    opens_at: nowIso, closes_at: closesIso, resolves_at: closesIso, correct_option_id: null,
    status: "open", created_at: nowIso, is_market: false, resolution: "consensus",
    resolve_rules: null, resolution_meta: null,
  };
  let { error } = await sb.from("questions").insert(q);
  if (error) { const { resolution_meta: _m, resolve_rules: _r, ...r2 } = q; ({ error } = await sb.from("questions").insert(r2)); }
  console.log(`      ${error ? "ERR " + error.message : "created ✓"}`); if (!error) made++;
}
console.log(`\n${APPLY ? `✓ APPLIED — ${made} new poll(s)` : "(dry run — add --apply)"}`);
