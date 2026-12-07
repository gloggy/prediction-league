// Seed EVERGREEN backup content — the fallback pool every league draws from when
// its own categories are dry (see getOpenQuestionsForLeague). Without this, a
// fresh private league whose chosen categories have no open question shows the
// "אין שאלות פתוחות" empty state. Run this once before launch (and top it up
// whenever you like).
//
//   node scripts/seed-backup-questions.cjs           # insert (skips existing by text)
//   node scripts/seed-backup-questions.cjs --reset    # delete these, then re-insert
//
// Every question here:
//   • lives in a BACKUP category (activity = 'backup': זה או זה / שאלות חמות /
//     חיי יומיום / שאלות ליגה / בינה מלאכותית / תחבורה ציבורית),
//   • is a self-resolving CONSENSUS question (resolution = 'consensus'): it
//     auto-settles at close to the answer MOST people picked — no external truth,
//     no admin work. Ties / zero-votes are voided automatically.
//   • opens now and closes on a staggered 1–5 day window, so there's always a
//     mix of fresh and closing-soon content.
//
// Run against YOUR Supabase (.env.local). Idempotent (skips by exact text).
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

// slug · text · options · closesInDays (opens now; consensus auto-resolves at close)
const Q = [
  // ── זה או זה ───────────────────────────────────────────────────────────────
  { slug: "this_or_that", text: "מה עדיף בבוקר?",                     o: opts("קפה", "תה", "שוקו"),         days: 1 },
  { slug: "this_or_that", text: "פיצה — עם אננס או בלי?",             o: opts("עם אננס", "בלי אננס"),        days: 1 },
  { slug: "this_or_that", text: "חוף ים או בריכה?",                   o: opts("חוף ים", "בריכה"),            days: 2 },
  { slug: "this_or_that", text: "במבה או ביסלי?",                     o: opts("במבה", "ביסלי"),              days: 2 },
  { slug: "this_or_that", text: "סוף שבוע מושלם — בבית או בחוץ?",     o: opts("בבית", "בחוץ"),               days: 3 },
  { slug: "this_or_that", text: "קיץ או חורף?",                       o: opts("קיץ", "חורף"),                days: 3 },

  // ── שאלות חמות ─────────────────────────────────────────────────────────────
  { slug: "hot", text: "הוויכוח הנצחי: חתולים או כלבים?",             o: opts("חתולים", "כלבים"),            days: 2 },
  { slug: "hot", text: "סדרה חדשה — לזלול במכה או פרק בשבוע?",        o: opts("הכול במכה", "פרק בשבוע"),      days: 2 },
  { slug: "hot", text: "מה הכי חשוב בחופשה?",                         o: opts("לנוח", "לטייל", "לאכול טוב"), days: 3 },
  { slug: "hot", text: "אם היו לכם 3 משאלות — מה קודם?",             o: opts("עושר", "בריאות", "אושר"),     days: 3 },

  // ── חיי יומיום ─────────────────────────────────────────────────────────────
  { slug: "lifestyle", text: "מתקלחים בעיקר בבוקר או בערב?",          o: opts("בבוקר", "בערב"),              days: 1 },
  { slug: "lifestyle", text: "מצב הטלפון שלכם רוב היום?",             o: opts("שקט", "רטט", "צליל"),         days: 2 },
  { slug: "lifestyle", text: "איך אתם אוכלים ביצה קשה?",              o: opts("עם מלח", "בלי כלום", "במג'דרה / סלט"), days: 3 },

  // ── שאלות ליגה ─────────────────────────────────────────────────────────────
  { slug: "league_questions", text: "מה הכי כיף בליגה?",              o: opts("לנצח", "לנחש נכון", "לעקוף חבר"), days: 2 },
  { slug: "league_questions", text: "מה הכי חשוב כדי לנחש טוב?",      o: opts("ידע", "אינטואיציה", "קצת מזל"), days: 3 },

  // ── בינה מלאכותית ──────────────────────────────────────────────────────────
  { slug: "ai", text: "בעוד 5 שנים, AI בעיקר יעזור לנו או יפחיד אותנו?", o: opts("יעזור", "יפחיד", "גם וגם"), days: 3 },
  { slug: "ai", text: "אתם אומרים 'תודה' לצ'אטבוט?",                  o: opts("כן, תמיד", "לפעמים", "אף פעם"), days: 3 },

  // ── תחבורה ציבורית ─────────────────────────────────────────────────────────
  { slug: "public_transport", text: "הדרך הכי טובה להגיע לעבודה?",    o: opts("רכבת", "אוטובוס", "רכב פרטי", "אופניים"), days: 2 },
  { slug: "public_transport", text: "ברכבת — חלון או מעבר?",          o: opts("חלון", "מעבר"),               days: 3 },
];

async function main() {
  const { data: cats } = await sb.from("categories").select("id, slug, activity");
  const catId = Object.fromEntries((cats || []).map((c) => [c.slug, c.id]));
  const backupSlugs = new Set((cats || []).filter((c) => c.activity === "backup").map((c) => c.slug));
  const texts = Q.map((q) => q.text);

  if (RESET) {
    const { error } = await sb.from("questions").delete().in("text_he", texts);
    console.log(error ? "reset failed: " + error.message : "reset: removed previous backup questions");
  }

  const { data: existing } = await sb.from("questions").select("text_he").in("text_he", texts);
  const have = new Set((existing || []).map((q) => q.text_he));

  let made = 0;
  for (const q of Q) {
    if (have.has(q.text)) { console.log("exists, skip:", q.text); continue; }
    const cid = catId[q.slug];
    if (!cid) { console.error("no category for slug", q.slug, "— run the migration first. skip:", q.text); continue; }
    if (!backupSlugs.has(q.slug)) {
      console.warn(`warning: '${q.slug}' is not a backup category (run migration 0012); seeding anyway.`);
    }
    const { error } = await sb.from("questions").insert({
      id: crypto.randomUUID(),
      text_he: q.text,
      category_id: cid,
      options: q.o,
      opens_at: hrs(-2),            // open right now
      closes_at: hrs(q.days * 24),  // staggered close → auto-resolves to the plurality
      resolves_at: null,            // consensus resolver stamps this at close
      correct_option_id: null,
      status: "open",
      created_at: new Date().toISOString(),
      is_market: false,
      resolution: "consensus",
    });
    if (error) { console.error("insert failed:", q.text, error.message); continue; }
    made++;
    console.log(`+ [consensus · ${q.slug}] ${q.text}`);
  }

  console.log(`\ndone. inserted ${made} evergreen backup question(s). Every league now has fallback content; they auto-resolve to the crowd's answer at close.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
