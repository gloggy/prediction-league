// Seed the FIRST WEEK's real content (launch Thu 11.6 → Fri 19.6.2026, World Cup
// opening week). Curated down from the GPT lists to the most engaging ~1–2 per
// category per day, so combined with the in-app cap (MAX_DAILY_QUESTIONS) each
// league sees ~1–4 daily questions.
//
//   node scripts/seed-week-questions.cjs
//
// ⚠️ This REPLACES the main daily/weekly question pool: it first deletes every
// NON-market question in NON-backup categories (the old placeholder week set),
// then inserts the curated content below. It leaves the market (שוק) questions and
// the evergreen backup pool (seed-backup-questions.cjs) untouched. Re-running is
// safe (it clears + re-inserts). Run before real play — clearing a question also
// clears its votes.
//
// Two kinds, both real-week:
//   • external  → a real outcome (match result, index close, …); you / the agent resolve.
//   • consensus → opinion/community poll; auto-resolves to the crowd's pick, no points.
// Times are Israel (June = IDT = UTC+3).
const fs = require("fs");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const env = fs.readFileSync(".env.local", "utf8");
const get = (k) => (env.match(new RegExp("^" + k + "=(.*)$", "m")) || [])[1]?.trim();
const sb = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});

// First admin = league owner, second (optional) = co-admin. From ADMIN_EMAIL in .env.local.
const [OWNER_EMAIL, COADMIN_EMAIL] = (get("ADMIN_EMAIL") || "").split(",").map((e) => e.trim().toLowerCase());

const opts = (...labels) => labels.map((t, i) => ({ id: String.fromCharCode(97 + i), text_he: t }));
// Jerusalem wall-clock (IDT, UTC+3) on a June 2026 day → UTC ISO.
const at = (day, hour, min = 0) => new Date(Date.UTC(2026, 5, day, hour - 3, min, 0)).toISOString();

// slug · text · options · open day/hour · close day/hour/min · resolution · rh = resolve hours after close
// E = external (real outcome), C = consensus (opinion poll, auto-resolves).
const E = "external", C = "consensus";
const Q = [
  // ── Thu 11.6 — opening day / World Cup kickoff ──────────────────────────────
  { slug: "mundial",   res: E, text: "האם מקסיקו תנצח את דרום אפריקה במשחק הפתיחה של המונדיאל?", o: opts("כן", "לא"), od: 11, cd: 11, ch: 21, cm: 45 },
  { slug: "mundial",   res: E, text: "כמה שערים יהיו במשחק הפתיחה מקסיקו–דרום אפריקה?", o: opts("0–1", "2", "3+"), od: 11, cd: 11, ch: 21, cm: 45 },
  { slug: "us_stocks", res: E, text: "האם נאסד״ק יסיים את יום המסחר בירוק?", o: opts("כן", "לא"), od: 11, cd: 11, ch: 16, cm: 25, rh: 8 },
  { slug: "economy",   res: E, text: "האם מדד ת״א 35 יסגור היום בעלייה?", o: opts("כן", "לא"), od: 11, cd: 11, ch: 16, cm: 25, rh: 2 },
  { slug: "big_brother", res: E, text: "מה יקרה בפרק הקרוב של האח הגדול?", o: opts("ריב מרכזי", "משימה חדשה", "הדחה", "פרק רגוע"), od: 11, cd: 11, ch: 20, cm: 30 },
  { slug: "news",      res: C, text: "מה יהיה הנושא המרכזי בכותרות בישראל עד הערב?", o: opts("ביטחון", "מונדיאל", "פוליטיקה", "כלכלה"), od: 11, cd: 11, ch: 20 },

  // ── Fri 12.6 — host nations / first weekend ─────────────────────────────────
  { slug: "mundial",   res: E, text: "האם ארה״ב תנצח את פרגוואי?", o: opts("כן", "לא"), od: 12, cd: 13, ch: 3, cm: 45 },
  { slug: "weather",   res: E, text: "איפה יהיה חם יותר בשישי בצהריים?", o: opts("תל אביב", "ירושלים", "אותו דבר בערך"), od: 12, cd: 12, ch: 12 },
  { slug: "tv",        res: C, text: "מה יהיה התוכן הכי מדובר בסוף השבוע?", o: opts("מונדיאל", "האח הגדול", "חדשות", "סדרה חדשה"), od: 12, cd: 13, ch: 22 },

  // ── Sat 13.6 — Brazil / NBA / weekend ───────────────────────────────────────
  { slug: "mundial",   res: E, text: "האם ברזיל תנצח את מרוקו?", o: opts("כן", "לא"), od: 13, cd: 13, ch: 22, cm: 45 },
  { slug: "mundial",   res: E, text: "האם ברזיל תבקיע לפחות 2 שערים מול מרוקו?", o: opts("כן", "לא"), od: 13, cd: 13, ch: 22, cm: 45 },
  { slug: "nba",       res: E, text: "האם משחק 5 בגמר ה־NBA יתקיים בפועל?", o: opts("כן", "לא"), od: 13, cd: 14, ch: 3, cm: 15 },
  { slug: "movies_series", res: C, text: "מה ימשוך יותר קהל בסוף השבוע?", o: opts("סרט בקולנוע", "סדרה בנטפליקס", "ריאליטי", "מונדיאל"), od: 13, cd: 13, ch: 22 },

  // ── Sun 14.6 — Germany, Netherlands, tennis ─────────────────────────────────
  { slug: "mundial",   res: E, text: "האם הולנד תנצח את יפן?", o: opts("כן", "לא"), od: 14, cd: 14, ch: 21, cm: 45 },
  { slug: "mundial",   res: E, text: "האם גרמניה תנצח את קוראסאו בהפרש של 3 שערים ומעלה?", o: opts("כן", "לא"), od: 14, cd: 14, ch: 18, cm: 45 },
  { slug: "tennis",    res: E, text: "האם גמר הנשים בקווינס יגיע ל־3 מערכות?", o: opts("כן", "לא"), od: 14, cd: 14, ch: 14 },
  { slug: "economy",   res: E, text: "האם מדד ת״א 35 יסגור היום בעלייה? (א׳)", o: opts("כן", "לא"), od: 14, cd: 14, ch: 16, cm: 25, rh: 2 },

  // ── Mon 15.6 — Spain, Belgium, markets ──────────────────────────────────────
  { slug: "mundial",   res: E, text: "מי תנצח: ספרד או כף ורדה?", o: opts("ספרד", "תיקו", "כף ורדה"), od: 15, cd: 15, ch: 18, cm: 45 },
  { slug: "mundial",   res: E, text: "מי תנצח: בלגיה או מצרים?", o: opts("בלגיה", "תיקו", "מצרים"), od: 15, cd: 15, ch: 21, cm: 45 },
  { slug: "us_stocks", res: E, text: "מי יסיים חזק יותר היום?", o: opts("נאסד״ק", "S&P 500", "דאו ג׳ונס"), od: 15, cd: 15, ch: 16, cm: 25, rh: 8 },

  // ── Tue 16.6 — France, Uruguay, NBA game 6 ──────────────────────────────────
  { slug: "mundial",   res: E, text: "האם צרפת תנצח את סנגל?", o: opts("כן", "לא"), od: 16, cd: 16, ch: 21, cm: 45 },
  { slug: "mundial",   res: E, text: "מי תנצח: אורוגוואי או ערב הסעודית?", o: opts("אורוגוואי", "תיקו", "ערב הסעודית"), od: 16, cd: 16, ch: 18, cm: 45 },
  { slug: "nba",       res: E, text: "האם משחק 6 בגמר ה־NBA יתקיים בפועל?", o: opts("כן", "לא"), od: 16, cd: 17, ch: 3, cm: 15 },
  { slug: "news",      res: C, text: "מה יהיה הנושא הכי חם בישראל עד הערב?", o: opts("ביטחון", "מונדיאל", "פוליטיקה", "כלכלה"), od: 16, cd: 16, ch: 20 },

  // ── Wed 17.6 — Argentina / England / mid-week ───────────────────────────────
  { slug: "mundial",   res: E, text: "האם אנגליה תנצח את קרואטיה?", o: opts("כן", "לא"), od: 17, cd: 17, ch: 22, cm: 45 },
  { slug: "mundial",   res: E, text: "מי תנצח: ארגנטינה או אלג׳יריה?", o: opts("ארגנטינה", "תיקו", "אלג׳יריה"), od: 17, cd: 17, ch: 18, cm: 45 },
  { slug: "us_stocks", res: E, text: "האם Nvidia תסיים את יום המסחר בירוק?", o: opts("כן", "לא"), od: 17, cd: 17, ch: 16, cm: 25, rh: 8 },
  { slug: "elections", res: E, text: "האם יתפרסם סקר מנדטים חדש עד שישי בצהריים?", o: opts("כן", "לא"), od: 17, cd: 19, ch: 12 },

  // ── Thu 18.6 — Portugal / week winding down ─────────────────────────────────
  { slug: "mundial",   res: E, text: "האם פורטוגל תנצח את קונגו?", o: opts("כן", "לא"), od: 18, cd: 18, ch: 21, cm: 45 },
  { slug: "mundial",   res: E, text: "כמה שערים תבקיע פורטוגל מול קונגו?", o: opts("0–1", "2", "3+"), od: 18, cd: 18, ch: 21, cm: 45 },
  { slug: "us_stocks", res: E, text: "האם נאסד״ק יעלה ביותר מ־1% היום?", o: opts("כן", "לא"), od: 18, cd: 18, ch: 16, cm: 25, rh: 8 },
  { slug: "movies_series", res: C, text: "מה יעניין יותר את הקהל הישראלי עד סוף השבוע?", o: opts("סדרה חדשה", "האח הגדול", "מונדיאל", "חדשות"), od: 18, cd: 19, ch: 18 },

  // ── Fri 19.6 — week close / wrap-up ─────────────────────────────────────────
  { slug: "mundial",   res: E, text: "האם ארה״ב תנצח את המשחק השני שלה במונדיאל?", o: opts("כן", "לא"), od: 19, cd: 19, ch: 21, cm: 45 },
  { slug: "nba",       res: E, text: "האם משחק 7 בגמר ה־NBA יתקיים בפועל?", o: opts("כן", "לא"), od: 19, cd: 19, ch: 23, cm: 59 },
  { slug: "us_stocks", res: E, text: "האם S&P 500 יסיים את השבוע בעלייה?", o: opts("כן", "לא"), od: 19, cd: 19, ch: 16, cm: 25, rh: 8 },
  { slug: "mundial",   res: C, text: "מה היה הסיפור הכי גדול של שבוע הפתיחה?", o: opts("משחק הפתיחה", "ברזיל", "ארגנטינה", "הפתעה של נבחרת קטנה"), od: 19, cd: 19, ch: 23 },

  // ── News & politics (feeds the "חדשות ופוליטיקה" public league) ─────────────
  { slug: "israeli_politics", res: E, text: "האם תתקיים היום ישיבת מליאה בכנסת?", o: opts("כן", "לא"), od: 15, cd: 15, ch: 14, rh: 6 },
  { slug: "israeli_politics", res: E, text: "האם תעלה היום הצעת חוק להצבעה במליאת הכנסת?", o: opts("כן", "לא"), od: 17, cd: 17, ch: 14, rh: 8 },
  { slug: "news",             res: E, text: "האם מהדורת החדשות המרכזית הערב תיפתח בנושא ביטחוני או מדיני?", o: opts("כן", "לא"), od: 16, cd: 16, ch: 19, cm: 45 },
  { slug: "geopolitics",      res: E, text: "האם תתפרסם השבוע ידיעה רשמית על מגעים מדיניים של ישראל באזור?", o: opts("כן", "לא"), od: 11, cd: 19, ch: 12 },
  { slug: "geopolitics",      res: C, text: "מה ישפיע הכי הרבה על ישראל השבוע?", o: opts("ביטחון", "כלכלה עולמית", "מדיניות ארה״ב", "אחר"), od: 11, cd: 19, ch: 12 },
  { slug: "israeli_politics", res: C, text: "מה הנושא שהכי מעסיק אתכם בפוליטיקה כרגע?", o: opts("ביטחון", "כלכלה", "מחירי דיור", "מערכת המשפט"), od: 11, cd: 11, ch: 22 },

  // ── Weekly (open all week, ≥4-day window → shown in "השאלות של השבוע") ───────
  { slug: "mundial",          res: C, text: "מי תהיה הנבחרת הכי מרשימה בשבוע הפתיחה?", o: opts("ברזיל", "ארגנטינה", "צרפת", "ספרד", "אחרת"), od: 11, cd: 19, ch: 23 },
  { slug: "nba",              res: E, text: "האם גמר ה־NBA יסתיים עד שישי בלילה?", o: opts("כן", "לא"), od: 11, cd: 19, ch: 23, cm: 59 },
  { slug: "israeli_football", res: E, text: "האם אחת מארבע הגדולות תכריז על החתמת שחקן חדש עד שישי הבא?", o: opts("כן", "לא"), od: 11, cd: 19, ch: 12 },
  { slug: "israeli_football", res: C, text: "איזו קבוצה תעשה הכי הרבה רעש בשוק ההעברות השבוע?", o: opts("מכבי ת״א", "מכבי חיפה", "בית״ר ירושלים", "הפועל ב״ש", "אחרת"), od: 11, cd: 19, ch: 12 },
  { slug: "champions_league", res: C, text: "מה יהיה הנושא הכי חם סביב ליגת האלופות השבוע?", o: opts("הגרלות מוקדמות", "רכש של קבוצות גדולות", "דירוג UEFA", "הכנות לעונה"), od: 11, cd: 19, ch: 12 },
];

function statusFor(opensIso, closesIso) {
  const now = Date.now();
  if (Date.parse(closesIso) <= now) return "closed";
  if (Date.parse(opensIso) <= now) return "open";
  return "draft";
}

async function ensurePublicLeague(catId, userByEmail) {
  const { data: existing } = await sb.from("leagues").select("id").eq("is_public", true).limit(1);
  if (existing && existing.length) { console.log("public league already exists — skipping"); return; }
  const owner = userByEmail[OWNER_EMAIL];
  if (!owner) { console.warn("owner account not found — skipping public league"); return; }
  const id = crypto.randomUUID();
  const code = Array.from(crypto.randomBytes(6)).map((b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
  await sb.from("leagues").insert({
    id, name: "הליגה הציבורית 🏆", creator_id: owner, invite_code: code,
    created_at: new Date().toISOString(), is_public: true,
  });
  const pubCats = ["israeli_football", "nba", "news", "movies_series", "big_brother", "economy"]
    .map((s) => catId[s]).filter(Boolean);
  if (pubCats.length) await sb.from("league_categories").insert(pubCats.map((cid) => ({ league_id: id, category_id: cid })));
  const members = [owner, userByEmail[COADMIN_EMAIL]].filter(Boolean);
  await sb.from("league_members").insert(members.map((uid) => ({ league_id: id, user_id: uid, joined_at: new Date().toISOString() })));
  console.log(`+ public league "הליגה הציבורית 🏆" (code ${code}) with ${members.length} member(s)`);
}

async function main() {
  const { data: cats } = await sb.from("categories").select("id, slug, activity");
  const catId = Object.fromEntries((cats || []).map((c) => [c.slug, c.id]));
  const backupIds = new Set((cats || []).filter((c) => c.activity === "backup").map((c) => c.id));
  const { data: users } = await sb.from("users").select("id, email");
  const userByEmail = Object.fromEntries((users || []).map((u) => [(u.email || "").toLowerCase(), u.id]));

  // Replace the old main daily/weekly pool: delete non-market questions in
  // non-backup categories, then insert the curated set. Markets + backup stay.
  const { data: all } = await sb.from("questions").select("id, category_id, is_market");
  const delIds = (all || []).filter((q) => !q.is_market && !backupIds.has(q.category_id)).map((q) => q.id);
  if (delIds.length) {
    const { error } = await sb.from("questions").delete().in("id", delIds);
    console.log(error ? "clear failed: " + error.message : `cleared ${delIds.length} old main-category question(s)`);
  }

  let made = 0, ext = 0, con = 0;
  for (const q of Q) {
    const cid = catId[q.slug];
    if (!cid) { console.error("no category for slug", q.slug, "— skip:", q.text); continue; }
    const opens_at = at(q.od, q.oh ?? 9, q.om ?? 0);
    const closes_at = at(q.cd, q.ch, q.cm ?? 0);
    const resolves_at = q.res === E ? new Date(Date.parse(closes_at) + (q.rh ?? 3) * 3600_000).toISOString() : null;
    const status = statusFor(opens_at, closes_at);
    const { error } = await sb.from("questions").insert({
      id: crypto.randomUUID(),
      text_he: q.text,
      category_id: cid,
      options: q.o,
      opens_at, closes_at, resolves_at,
      correct_option_id: null,
      status,
      created_at: new Date().toISOString(),
      is_market: false,
      resolution: q.res,
    });
    if (error) { console.error("insert failed:", q.text, error.message); continue; }
    made++; q.res === E ? ext++ : con++;
    console.log(`+ [${status} · ${q.res === E ? "external" : "poll"} · ${q.slug}] ${q.text}`);
  }

  await ensurePublicLeague(catId, userByEmail);
  console.log(`\ndone. inserted ${made} question(s): ${ext} external (you/agent resolve), ${con} opinion polls (auto-resolve).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
