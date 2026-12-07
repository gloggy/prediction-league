// Seed longer-running questions into שוק התחזיות (the LMSR market), which was
// looking empty. These open now and close over the coming weeks, so there's a
// real trading window. Additive + idempotent (skips by exact text).
//
//   node scripts/seed-market-questions.cjs           # insert (skips existing)
//   node scripts/seed-market-questions.cjs --reset    # delete these, then re-insert
//
// All are is_market=true, resolution=external (you / the agent settle them when
// the event concludes). Run against YOUR Supabase (.env.local).
const fs = require("fs");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const env = fs.readFileSync(".env.local", "utf8");
const get = (k) => (env.match(new RegExp("^" + k + "=(.*)$", "m")) || [])[1]?.trim();
const sb = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});
const RESET = process.argv.includes("--reset");

const opts = (...labels) => labels.map((t, i) => ({ id: String.fromCharCode(97 + i), text_he: t }));
// 2026, month 0-indexed (5 = June, 6 = July), Israel IDT = UTC+3.
const at = (m, d, h, mi = 0) => new Date(Date.UTC(2026, m, d, h - 3, mi)).toISOString();
const nowMinus = (h) => new Date(Date.now() - h * 3600_000).toISOString();

// slug · text · options · close month/day/hour(+min) · rh = resolve hours after close
const M = [
  { slug: "mundial",     text: "מי תזכה במונדיאל 2026? 🏆", o: opts("ארגנטינה", "ברזיל", "צרפת", "ספרד", "אנגליה", "אחרת"), cm: 6, cd: 18, ch: 23, rh: 6 },
  { slug: "mundial",     text: "האם ארגנטינה תעלה משלב הבתים במונדיאל?", o: opts("כן", "לא"), cm: 5, cd: 27, ch: 23, rh: 6 },
  { slug: "mundial",     text: "האם נבחרת מאפריקה תעפיל לשמינית הגמר?", o: opts("כן", "לא"), cm: 5, cd: 28, ch: 23, rh: 6 },
  { slug: "mundial",     text: "האם נבחרת ענקית תודח כבר בשלב הבתים?", o: opts("כן", "לא"), cm: 5, cd: 28, ch: 23, rh: 6 },
  { slug: "nba",         text: "מי תזכה באליפות ה-NBA העונה?", o: opts("ניקס", "ספרס"), cm: 5, cd: 23, ch: 4, rh: 4 },
  { slug: "us_stocks",   text: "מדד נאסד״ק יסיים את חודש יוני בעלייה?", o: opts("כן", "לא"), cm: 5, cd: 30, ch: 16, cmin: 25, rh: 8 },
  { slug: "dollar",      text: "שער הדולר יסיים את יוני מתחת ל-3.60 ₪?", o: opts("מתחת ל-3.60", "מעל 3.60"), cm: 5, cd: 30, ch: 15, rh: 2 },
  { slug: "ai",          text: "תוכרז גרסה חדשה גדולה של מודל AI מוביל עד סוף יוני?", o: opts("כן", "לא"), cm: 5, cd: 30, ch: 22, rh: 6 },
  { slug: "geopolitics", text: "יוכרז הסכם מדיני או הפסקת אש משמעותית במזרח התיכון עד סוף יוני?", o: opts("כן", "לא"), cm: 5, cd: 30, ch: 22, rh: 6 },
  { slug: "economy",     text: "מדד ת״א 35 יסיים את יוני מעל רמת הפתיחה של השבוע?", o: opts("כן", "לא"), cm: 5, cd: 30, ch: 16, cmin: 25, rh: 2 },
];

async function main() {
  const { data: cats } = await sb.from("categories").select("id, slug");
  const catId = Object.fromEntries((cats || []).map((c) => [c.slug, c.id]));
  const texts = M.map((m) => m.text);

  if (RESET) {
    const { error } = await sb.from("questions").delete().in("text_he", texts);
    console.log(error ? "reset failed: " + error.message : "reset: removed previous market questions");
  }
  const { data: existing } = await sb.from("questions").select("text_he").in("text_he", texts);
  const have = new Set((existing || []).map((q) => q.text_he));
  const opens = nowMinus(2); // open right now

  let made = 0;
  for (const m of M) {
    if (have.has(m.text)) { console.log("exists, skip:", m.text); continue; }
    const cid = catId[m.slug];
    if (!cid) { console.error("no category for", m.slug, "— skip:", m.text); continue; }
    const closes = at(m.cm, m.cd, m.ch, m.cmin ?? 0);
    const resolves = new Date(Date.parse(closes) + (m.rh ?? 6) * 3600_000).toISOString();
    const status = Date.parse(closes) <= Date.now() ? "closed" : Date.parse(opens) <= Date.now() ? "open" : "draft";
    const { error } = await sb.from("questions").insert({
      id: crypto.randomUUID(), text_he: m.text, category_id: cid, options: m.o,
      opens_at: opens, closes_at: closes, resolves_at: resolves, correct_option_id: null,
      status, created_at: new Date().toISOString(), is_market: true, resolution: "external",
    });
    if (error) { console.error("insert failed:", m.text, error.message); continue; }
    made++;
    console.log(`+ [${status} · market · ${m.slug}] ${m.text}`);
  }
  console.log(`\ndone. inserted ${made} market question(s) into שוק התחזיות.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
