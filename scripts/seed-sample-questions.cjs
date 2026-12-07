// Seed a SAMPLE QUESTION POOL for testing resolution agents.
//
//   node scripts/seed-sample-questions.cjs           # insert (skips existing by text)
//   node scripts/seed-sample-questions.cjs --reset    # delete these samples, then re-insert
//
// Why this exists: an agent that "scans questions past their deadline and decides
// the outcome" needs questions whose resolve-time has ALREADY passed the moment
// it runs. So every timestamp here is RELATIVE to now (offsets in hours) and
// computed at run time — not hardcoded dates. Result:
//   • status "closed" + resolves_at in the past  → ready for the agent to resolve NOW
//   • status "open"                              → still trading/voting
//   • status "draft"                             → opens later
// correct_option_id is left null on purpose — that's what the agent fills in.
//
// These are editable TEMPLATES (real-world, externally checkable phrasings). Tweak
// the texts/dates to match real events you want your agent to verify. Run against
// YOUR sandbox Supabase (.env.local) — never needs production DB access.
const fs = require("fs");
const { createClient } = require("@supabase/supabase-js");

const env = fs.readFileSync(".env.local", "utf8");
const get = (k) => (env.match(new RegExp("^" + k + "=(.*)$", "m")) || [])[1]?.trim();
const sb = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});
const RESET = process.argv.includes("--reset");

const opts = (...labels) => labels.map((t, i) => ({ id: String.fromCharCode(97 + i), text_he: t }));
const hrs = (n) => new Date(Date.now() + n * 3600_000).toISOString();

// slug · text · options · market? · opensInH · closesInH · resolvesInH (hours from now)
const Q = [
  // ── READY TO RESOLVE: closed, resolve-time already passed ──────────────────
  { slug: "weather",          text: "האם אתמול עברה הטמפרטורה המקסימלית בתל אביב את 30°C?", o: opts("כן", "לא"),                       opensInH: -48, closesInH: -20, resolvesInH: -4 },
  { slug: "economy",          text: "האם מדד ת״א 35 סגר אתמול בעלייה?",                     o: opts("כן", "לא"),                       opensInH: -48, closesInH: -18, resolvesInH: -3 },
  { slug: "dollar",           text: "האם שער הדולר היציג האחרון נקבע מעל 3.70 ₪?",          o: opts("מעל 3.70", "מתחת ל-3.70"),         opensInH: -48, closesInH: -16, resolvesInH: -2 },
  { slug: "israeli_football", text: "מי ניצח בדרבי תל אביב האחרון?",                        o: opts("מכבי", "הפועל", "תיקו"),           opensInH: -72, closesInH: -10, resolvesInH: -1 },
  { slug: "nba",              text: "האם הקבוצה המארחת ניצחה במשחק ה-NBA האחרון של הלילה?",  o: opts("כן", "לא"),                       opensInH: -24, closesInH: -8,  resolvesInH: -1 },
  { slug: "news",             text: "האם בנק ישראל הותיר את הריבית ללא שינוי בהחלטה האחרונה?", o: opts("כן", "לא"),                     opensInH: -72, closesInH: -6,  resolvesInH: -1 },

  // ── CLOSING SOON: open now, deadline in a few hours ────────────────────────
  { slug: "economy",          text: "האם מדד ת״א 35 יסגור היום בעלייה?",                    o: opts("כן", "לא"),                       opensInH: -6,  closesInH: 3,   resolvesInH: 5 },
  { slug: "dollar",           text: "שער הדולר בסגירת המסחר היום — מעל 3.72 ₪?",            o: opts("מעל 3.72", "מתחת ל-3.72"),         opensInH: -6,  closesInH: 4,   resolvesInH: 6 },

  // ── OPEN: trading/voting window of a day or two ────────────────────────────
  { slug: "euroleague",       text: "האם מכבי תל אביב תנצח במשחק היורוליג הקרוב?",          o: opts("כן", "לא"),                       opensInH: -2,  closesInH: 8,   resolvesInH: 12 },
  { slug: "israeli_politics", text: "האם תתקיים השבוע הצבעת אי-אמון במליאת הכנסת?",         o: opts("כן", "לא"),                       opensInH: -2,  closesInH: 48,  resolvesInH: 56 },
  { slug: "big_brother",      text: "האם תתרחש הדחה בפרק הקרוב של 'האח הגדול'?",            o: opts("כן", "לא"),                       opensInH: -2,  closesInH: 24,  resolvesInH: 28 },
  { slug: "mundial",          text: "האם נבחרת ישראל תרשום ניצחון במשחק המוקדמות הקרוב?",   o: opts("כן", "לא"),                       opensInH: -2,  closesInH: 72,  resolvesInH: 80 },

  // ── UPCOMING: opens later (status draft) ───────────────────────────────────
  { slug: "weather",          text: "האם סוף השבוע הקרוב יהיה שרבי בת״א (מעל 33°C)?",       o: opts("כן", "לא"),                       opensInH: 12,  closesInH: 60,  resolvesInH: 72 },

  // ── MARKET (LMSR) questions — global, show in /market ──────────────────────
  { slug: "economy",          text: "מדד ת״א 35 יעלה השבוע (עד שישי)?",                     o: opts("כן", "לא"),                       market: true, opensInH: -4,  closesInH: 120, resolvesInH: 130 },
  { slug: "geopolitics",      text: "האם יוכרז הסכם דיפלומטי חדש במזרח התיכון עד סוף החודש?", o: opts("כן", "לא"),                     market: true, opensInH: -4,  closesInH: 480, resolvesInH: 500 },
  { slug: "israeli_football", text: "מי תזכה באליפות ליגת העל העונה?",                       o: opts("מכבי ת״א", "הפועל ב״ש", "אחרת"),  market: true, opensInH: -4,  closesInH: 700, resolvesInH: 720 },
  // A closed market, ready for the agent to settle now:
  { slug: "economy",          text: "מדד ת״א 35 סגר אתמול מעל 2000 נקודות?",                o: opts("כן", "לא"),                       market: true, opensInH: -48, closesInH: -20, resolvesInH: -2 },
];

function statusFor(opensInH, closesInH) {
  if (closesInH <= 0) return "closed";
  if (opensInH <= 0) return "open";
  return "draft";
}

async function main() {
  const { data: cats } = await sb.from("categories").select("id, slug");
  const catId = Object.fromEntries((cats || []).map((c) => [c.slug, c.id]));
  const texts = Q.map((q) => q.text);

  if (RESET) {
    const { error } = await sb.from("questions").delete().in("text_he", texts);
    console.log(error ? "reset failed: " + error.message : "reset: removed previous sample questions");
  }

  const { data: existing } = await sb.from("questions").select("text_he").in("text_he", texts);
  const have = new Set((existing || []).map((q) => q.text_he));

  let made = 0;
  for (const q of Q) {
    if (have.has(q.text)) { console.log("exists, skip:", q.text); continue; }
    const cid = catId[q.slug];
    if (!cid) { console.error("no category for slug", q.slug, "— skip:", q.text); continue; }
    const status = statusFor(q.opensInH, q.closesInH);
    const { error } = await sb.from("questions").insert({
      id: crypto.randomUUID(),
      text_he: q.text,
      category_id: cid,
      options: q.o,
      opens_at: hrs(q.opensInH),
      closes_at: hrs(q.closesInH),
      resolves_at: hrs(q.resolvesInH),
      correct_option_id: null,
      status,
      created_at: new Date().toISOString(),
      is_market: !!q.market,
    });
    if (error) { console.error("insert failed:", q.text, error.message); continue; }
    made++;
    console.log(`+ [${status}${q.market ? " · market" : ""}] ${q.text}`);
  }

  const ready = Q.filter((q) => statusFor(q.opensInH, q.closesInH) === "closed").length;
  console.log(`\ndone. inserted ${made} question(s). ~${ready} are already past their deadline and awaiting resolution (the agent's targets).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
