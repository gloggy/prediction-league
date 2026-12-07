// One-off: seed real test content — a few public leagues + real questions for
// tomorrow. Idempotent (skips leagues/questions that already exist by name/text).
// Run from the project dir: node scripts/seed-content.cjs
const fs = require("fs");
const { createClient } = require("@supabase/supabase-js");

const env = fs.readFileSync(".env.local", "utf8");
const get = (k) => (env.match(new RegExp("^" + k + "=(.*)$", "m")) || [])[1]?.trim();
const sb = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});
const ADMIN_EMAIL = get("ADMIN_EMAIL");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = () => Array.from({ length: 6 }, () => ALPHABET[(Math.random() * ALPHABET.length) | 0]).join("");
const opts = (...labels) => labels.map((t, i) => ({ id: String.fromCharCode(97 + i), text_he: t }));

// Tomorrow at HH:00 Israel time (June = IDT, UTC+3), as a UTC ISO string.
function tomorrow(hour) {
  const il = new Date(Date.now() + 3 * 3600_000);
  il.setUTCDate(il.getUTCDate() + 1);
  il.setUTCHours(hour, 0, 0, 0);
  return new Date(il.getTime() - 3 * 3600_000).toISOString();
}

// 3 categories max per league (app rule).
const LEAGUES = [
  { name: "ליגת הספורט 🏀⚽", cats: ["nba", "euroleague", "israeli_football"] },
  { name: "חדשות ופוליטיקה 📰", cats: ["news", "geopolitics", "israeli_politics"] },
  { name: "מעורב — הכל כלול 🎲", cats: ["economy", "weather", "dollar"] },
];

const QUESTIONS = [
  { slug: "economy", text: "האם מדד ת״א 35 יסגור מחר בעלייה?", o: opts("כן", "לא") },
  { slug: "dollar", text: "שער הדולר בסוף יום המסחר מחר — מעל 3.70 ₪?", o: opts("מעל 3.70", "מתחת ל-3.70") },
  { slug: "weather", text: "האם הטמפרטורה בתל אביב תעבור מחר 30°C?", o: opts("כן", "לא") },
  { slug: "israeli_football", text: "מי ינצח בדרבי מחר?", o: opts("מכבי", "הפועל", "תיקו") },
  { slug: "nba", text: "האם משחק ה-NBA הגדול הלילה ייגמר בהפרש דו-ספרתי?", o: opts("כן", "לא") },
  { slug: "israeli_politics", text: "האם תתקיים מחר הצבעה במליאת הכנסת?", o: opts("כן", "לא") },
  { slug: "euroleague", text: "האם מכבי תל אביב תנצח במשחק היורוליג הבא?", o: opts("כן", "לא") },
  // Market (LMSR) questions:
  { slug: "economy", text: "מדד ת״א 35 יעלה השבוע?", o: opts("כן", "לא"), market: true },
  { slug: "geopolitics", text: "האם יוכרז הסכם דיפלומטי חדש במזרח התיכון החודש?", o: opts("כן", "לא"), market: true },
];

async function main() {
  // Admin user (the leagues' creator).
  const { data: admin } = await sb.from("users").select("id, display_name").eq("email", ADMIN_EMAIL).maybeSingle();
  if (!admin) {
    console.error("No admin user found for", ADMIN_EMAIL, "— sign in once first.");
    process.exit(1);
  }
  // Categories by slug.
  const { data: cats } = await sb.from("categories").select("id, slug");
  const catId = Object.fromEntries((cats || []).map((c) => [c.slug, c.id]));

  // Existing invite codes (avoid collision) + league names (idempotency).
  const { data: existingLeagues } = await sb.from("leagues").select("name, invite_code");
  const usedCodes = new Set((existingLeagues || []).map((l) => l.invite_code));
  const existingNames = new Set((existingLeagues || []).map((l) => l.name));

  for (const L of LEAGUES) {
    if (existingNames.has(L.name)) { console.log("league exists, skip:", L.name); continue; }
    let c = code();
    while (usedCodes.has(c)) c = code();
    usedCodes.add(c);
    const id = crypto.randomUUID();
    const { error: e1 } = await sb.from("leagues").insert({
      id, name: L.name, creator_id: admin.id, invite_code: c, is_public: true, created_at: new Date().toISOString(),
    });
    if (e1) { console.error("league insert failed:", L.name, e1.message); continue; }
    const lcRows = L.cats.map((s) => ({ league_id: id, category_id: catId[s] })).filter((r) => r.category_id);
    if (lcRows.length) await sb.from("league_categories").insert(lcRows);
    await sb.from("league_members").insert({ league_id: id, user_id: admin.id, joined_at: new Date().toISOString() });
    console.log("created public league:", L.name, "(code " + c + ")");
  }

  // Questions for tomorrow (open now, close tomorrow evening).
  const { data: existingQs } = await sb.from("questions").select("text_he");
  const existingTexts = new Set((existingQs || []).map((q) => q.text_he));
  const opens = new Date().toISOString();
  for (const Q of QUESTIONS) {
    if (existingTexts.has(Q.text)) { console.log("question exists, skip:", Q.text); continue; }
    const cid = catId[Q.slug];
    if (!cid) { console.error("no category for slug", Q.slug, "— skip:", Q.text); continue; }
    const { error } = await sb.from("questions").insert({
      id: crypto.randomUUID(),
      text_he: Q.text,
      category_id: cid,
      options: Q.o,
      opens_at: opens,
      closes_at: tomorrow(20),
      resolves_at: tomorrow(22),
      correct_option_id: null,
      status: "open",
      created_at: new Date().toISOString(),
      is_market: !!Q.market,
    });
    if (error) console.error("question insert failed:", Q.text, error.message);
    else console.log((Q.market ? "created market Q: " : "created Q: ") + Q.text);
  }
  console.log("done.");
}

main().catch((e) => { console.error(e); process.exit(1); });
