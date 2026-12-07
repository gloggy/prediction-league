// Manual question-board management (2026-06-21 audit). Three sections:
//   resolve  — apply known outcomes via the live /api/resolve (handles market
//              payouts + vote scoring correctly + idempotently).
//   cancel   — void illogical / stale / fictional questions (all 0-engagement,
//              so no refunds needed; plain status='cancelled').
//   create   — publish web-verified questions for THIS WEEK.
// Read-only by default. Usage:  node scripts/manage-board.mjs <resolve|cancel|create|all> [--apply]
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

const SECTION = process.argv[2] || "all";
const APPLY = process.argv.includes("--apply");
const APP_URL = process.env.APP_URL || "http://localhost:3000";

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// ── 1) RESOLVE: real fixtures/events with confirmed outcomes ──────────────────
// opt "a"=first option, "b"=second. (yes/no Qs: a=כן b=לא)
const RESOLVE = [
  { id: "89237d70-bbfc-427e-a9be-8f64ef1a6a9e", opt: "a", ev: "ניקס זכו באליפות ה-NBA 2026, 4-1 על ספרס (13.6)." }, // champion (market, 5 trades) → Knicks
  { id: "ab7256d4-4330-4d77-9707-ade58cec91fd", opt: "b", ev: "הסדרה הסתיימה ב-5 משחקים — משחק 6 לא התקיים." },        // game 6 happen? → No
  { id: "8a44ddad-8ccf-45e8-8be6-3f0e8f9c1857", opt: "b", ev: "הגמר הוכרע בשבת 13.6, לא עד ליל שישי." },               // ended by Friday? → No
  { id: "a85da87e-88ba-40ae-bfe2-6c6d4e68095f", opt: "b", ev: "הולנד 2-2 יפן (14.6, בית F) — לא ניצחון." },             // NL beat Japan? → No
  { id: "b7a384cc-bb98-48ec-892f-4793413d2cbe", opt: "b", ev: "אורוגוואי 1-1 ערב הסעודית (15.6, בית H) — לא ניצחון." }, // Uruguay beat Saudi? → No
];

// ── 2) CANCEL: illogical / stale / fictional (all verified 0-engagement) ──────
const CANCEL = [
  { id: "0809d289-32e2-43ac-8fb8-b077b11709c4", reason: "מודל אנתרופיק בדוי בשם 'מיתוס' — לא קיים." },
  { id: "143effad-c889-4ab6-ba11-bb9bc9417ef8", reason: "מתייחס ל'מוקדמות' — שכבר הסתיימו; המונדיאל כבר בעיצומו." },
  { id: "2636ef70-95ab-4e49-bee7-a88148645bde", reason: "פלייאוף המוקדמות כבר הוכרע; ישראל לא במונדיאל 2026." },
  { id: "51916282-1d08-49ab-a4e2-534872d3ac1b", reason: "אלוף 'העונה הבאה' שנפתר ב-30.6 — תזמון שבור (העונה לא התחילה)." },
  { id: "0a357577-abe9-42ca-b433-5023eae786e4", reason: "ישראל כבר תקפה מתקני גרעין באיראן (פבר'-יוני 2026) — כבר קרה." },
  { id: "c5392e9a-19ed-482a-bb27-8707b8dfcdb3", reason: "ארה\"ב כבר השתתפה בתקיפה נגד איראן — כבר קרה." },
  { id: "868193bc-4519-4204-bdb3-32e9901dcc11", reason: "כפילות של 'יוכרז מודל AI חדש עד סוף יוני'." },
  { id: "a6dd68fd-13a9-42db-b8f3-ce6c15cffe65", reason: "GTA6 אושר ל-PS5/Xbox בלבד (19.11) — אין PC במקביל; כבר ידוע (לא)." },
  { id: "7afd4567-1633-4bd5-8071-694707edd021", reason: "טיוטה: 'מוקדמות' פורטוגל/ספרד שכבר הסתיימו." },
  { id: "f521df02-4160-47a1-b241-c7546a787131", reason: "טיוטה: 'מוקדמות' שווייץ/איטליה — ואיטליה כלל לא העפילה למונדיאל 2026." },
];

// ── 3) CREATE: web-verified questions for THIS WEEK (real fixtures + grounded) ─
const YN = [{ id: "a", text_he: "כן" }, { id: "b", text_he: "לא" }];
const CAT = { mundial: 8, dollar: 4, us_stocks: 23 };
const CREATE = [
  // 2026 World Cup group-stage fixtures (verified real matchups & dates).
  { cat: CAT.mundial, text: "האם נבחרת אנגליה תנצח את גאנה במשחק שלהן (שלישי, 23.6)?",
    closes: "2026-06-23T19:30:00.000Z", resolves: "2026-06-23T23:00:00.000Z",
    rules: "כן אם אנגליה מנצחת ב-90 הדקות. תיקו או הפסד = לא." },
  { cat: CAT.mundial, text: "האם נבחרת יפן תנצח את שוודיה במשחק שלהן (חמישי, 25.6)?",
    closes: "2026-06-25T22:30:00.000Z", resolves: "2026-06-26T02:00:00.000Z",
    rules: "כן אם יפן מנצחת ב-90 הדקות. תיקו או הפסד = לא." },
  { cat: CAT.mundial, text: "האם ארה\"ב, המארחת, תנצח את טורקיה במשחק שלהן (חמישי, 25.6)?",
    closes: "2026-06-26T01:30:00.000Z", resolves: "2026-06-26T05:00:00.000Z",
    rules: "כן אם נבחרת ארה\"ב מנצחת ב-90 הדקות. תיקו או הפסד = לא." },
  { cat: CAT.mundial, text: "האם נבחרת צרפת תנצח את נורבגיה (האלאנד) במשחק שלהן (שישי, 26.6)?",
    closes: "2026-06-26T18:30:00.000Z", resolves: "2026-06-26T22:00:00.000Z",
    rules: "כן אם צרפת מנצחת ב-90 הדקות. תיקו או הפסד = לא." },
  { cat: CAT.mundial, text: "האם נבחרת ספרד תנצח את אורוגוואי במשחק שלהן (שישי, 26.6)?",
    closes: "2026-06-26T23:30:00.000Z", resolves: "2026-06-27T03:00:00.000Z",
    rules: "כן אם ספרד מנצחת ב-90 הדקות. תיקו או הפסד = לא." },
  // Grounded markets (live values injected so the threshold sits near reality).
  { cat: CAT.dollar, text: "האם שער הדולר ייסגר מעל 3.00 ₪ ביום שישי, 26.6.2026? (כעת ~2.96 ₪)",
    closes: "2026-06-26T13:00:00.000Z", resolves: "2026-06-27T06:00:00.000Z",
    rules: "לפי שער הסגירה הרשמי (ECB/frankfurter) ל-26.6.2026. מעל 3.00 = כן.",
    meta: { type: "fx", base: "USD", quote: "ILS", op: ">=", value: 3.0, date: "2026-06-26" } },
  { cat: CAT.us_stocks, text: "האם מדד S&P 500 ייסגר ביום שישי (26.6) מעל מחיר הסגירה של שישי שעבר (19.6)?",
    closes: "2026-06-26T19:00:00.000Z", resolves: "2026-06-27T06:00:00.000Z",
    rules: "השוואת מחיר הסגירה של 26.6 מול הסגירה של 19.6. גבוה יותר = כן." },
];

// ── runners ───────────────────────────────────────────────────────────────────
async function doResolve() {
  console.log(`\n=== RESOLVE (${RESOLVE.length}) via ${APP_URL}/api/resolve ===`);
  for (const r of RESOLVE) {
    const { data: q } = await sb.from("questions").select("text_he,status,is_market").eq("id", r.id).single();
    const label = q ? `${q.is_market ? "📈 " : ""}${q.text_he.slice(0, 50)} [${q.status}]` : "(?)";
    console.log(`  → ${r.opt}  ${label}\n      ${r.ev}`);
    if (!APPLY) continue;
    const res = await fetch(`${APP_URL}/api/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.CRON_SECRET}` },
      body: JSON.stringify({ questionId: r.id, correctOptionId: r.opt, evidence: r.ev }),
    });
    console.log(`      ${res.status}: ${(await res.text()).slice(0, 160)}`);
  }
}

async function doCancel() {
  console.log(`\n=== CANCEL (${CANCEL.length}) ===`);
  for (const c of CANCEL) {
    const { data: q } = await sb.from("questions").select("text_he,status").eq("id", c.id).single();
    console.log(`  ✗ ${q ? q.text_he.slice(0, 55) : "(missing)"} [${q?.status}]\n      ${c.reason}`);
    if (!APPLY || !q) continue;
    const upd = await sb.from("questions").update({ status: "cancelled" })
      .eq("id", c.id).neq("status", "resolved").neq("status", "cancelled").select("id");
    console.log(`      ${upd.data?.length ? "cancelled ✓" : "no-op (already resolved/cancelled?)"}`);
  }
}

async function doCreate() {
  console.log(`\n=== CREATE (${CREATE.length}) ===`);
  const nowIso = new Date().toISOString();
  for (const c of CREATE) {
    const status = Date.parse(nowIso) <= Date.now() ? "open" : "draft";
    const q = {
      id: crypto.randomUUID(), text_he: c.text.trim(), category_id: c.cat, options: YN,
      opens_at: nowIso, closes_at: c.closes, resolves_at: c.resolves, correct_option_id: null,
      status, created_at: nowIso, is_market: false, resolution: "external",
      resolve_rules: c.rules ?? null, resolution_meta: c.meta ?? null,
    };
    console.log(`  + [cat ${c.cat}] ${c.text}\n      close ${c.closes} · resolve ${c.resolves}${c.meta ? " · meta:" + JSON.stringify(c.meta) : ""}`);
    if (!APPLY) continue;
    let { error } = await sb.from("questions").insert(q);
    if (error) { const { resolution_meta: _m, ...r1 } = q; ({ error } = await sb.from("questions").insert(r1)); }
    if (error) { const { resolution_meta: _m, resolve_rules: _r, ...r2 } = q; ({ error } = await sb.from("questions").insert(r2)); }
    console.log(`      ${error ? "ERROR: " + error.message : "created ✓ (" + status + ")"}`);
  }
}

if (SECTION === "resolve" || SECTION === "all") await doResolve();
if (SECTION === "cancel" || SECTION === "all") await doCancel();
if (SECTION === "create" || SECTION === "all") await doCreate();
console.log(`\n${APPLY ? "✓ APPLIED" : "(dry run — add --apply to execute)"}`);
