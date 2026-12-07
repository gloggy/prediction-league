import type { Database, MarketBet, Question, Vote } from "./types";
import { POINTS_CORRECT } from "./constants";
import { isoFromNow, jlmDateKey } from "./time";

// The demo seed. Built once on first run so a brand-new visitor who taps
// "enter as demo" immediately sees a populated product: a real league, friends
// on the leaderboard, open questions to vote on, one freshly-resolved correct
// prediction that pops the share card, public leagues to discover, and a live
// prediction market. This is the "image in your head".

const AVATAR = [
  "#F87171", "#FBBF24", "#34D399", "#60A5FA", "#A78BFA", "#F472B6", "#FB923C",
];

export function buildSeed(): Database {
  const now = new Date().toISOString();

  // --- Users -------------------------------------------------------------
  const streak = {
    current_streak: 0, longest_streak: 0, last_vote_date: null as string | null,
    streak_freezes_available: 1, last_freeze_grant_date: null as string | null,
  };
  const mkUser = (
    id: string, name: string, email: string, color: string, coins: number,
    seenAgoHours = 0,
  ) => ({
    id, display_name: name, email, avatar_color: color, banned: false,
    last_results_seen_at: seenAgoHours ? isoFromNow(-seenAgoHours) : now,
    created_at: now, coins, ...streak,
  });

  const users: Database["users"] = [
    mkUser("u-you", "אתה", "you@amarti.local", AVATAR[3], 120, 12),
    mkUser("u-dani", "דני", "dani@amarti.local", AVATAR[0], 260),
    mkUser("u-maya", "מאיה", "maya@amarti.local", AVATAR[5], 90),
    mkUser("u-yossi", "יוסי", "yossi@amarti.local", AVATAR[2], 180),
    mkUser("u-noa", "נועה", "noa@amarti.local", AVATAR[4], 60),
    mkUser("u-tom", "תומר", "tom@amarti.local", AVATAR[6], 140),
    mkUser("u-ron", "רון", "ron@amarti.local", "#22D3EE", 310),
    mkUser("u-gal", "גל", "gal@amarti.local", "#F59E0B", 75),
    mkUser("u-liat", "ליאת", "liat@amarti.local", "#EC4899", 200),
    mkUser("u-eden", "עדן", "eden@amarti.local", "#10B981", 100),
    mkUser("u-admin", "מנהל", "admin@amarti.local", AVATAR[1], 100),
  ];
  // Demo: "אתה" is on a 6-day streak with the last vote *yesterday*, so the very
  // next vote bumps to 7 — a milestone — to show off the full celebration.
  users[0].current_streak = 6;
  users[0].longest_streak = 8;
  users[0].last_vote_date = jlmDateKey(new Date(Date.now() - 86400_000));
  users[0].last_freeze_grant_date = jlmDateKey(new Date());

  // --- Categories --------------------------------------------------------
  const categories: Database["categories"] = [
    { id: 1, slug: "nba", name_he: "NBA", active: true },
    { id: 2, slug: "big_brother", name_he: "האח הגדול", active: true },
    { id: 3, slug: "weather", name_he: "מזג אוויר", active: true },
    { id: 4, slug: "dollar", name_he: "שקל/דולר", active: true },
    { id: 5, slug: "israeli_football", name_he: "כדורגל ישראלי", active: true },
    { id: 6, slug: "news", name_he: "חדשות", active: true },
    { id: 7, slug: "lifestyle", name_he: "חיי יומיום", active: true },
    { id: 8, slug: "mundial", name_he: "מונדיאל", active: true },
    { id: 9, slug: "geopolitics", name_he: "ביטחון וגיאופוליטיקה", active: true },
    { id: 10, slug: "economy", name_he: "כלכלה", active: true },
  ];

  // --- Leagues -----------------------------------------------------------
  const leagues: Database["leagues"] = [
    { id: "league-demo", name: "ליגת השכונה", creator_id: "u-dani", invite_code: "SHKUNA", created_at: now },
    { id: "league-mundial", name: "המונדיאל", creator_id: "u-admin", invite_code: "MUNDIAL", created_at: now, is_public: true },
    { id: "league-geo", name: "ביטחון וגיאופוליטיקה", creator_id: "u-admin", invite_code: "GEOPOL", created_at: now, is_public: true },
    { id: "league-economy", name: "כלכלה", creator_id: "u-admin", invite_code: "KALKALA", created_at: now, is_public: true },
  ];
  const league_categories: Database["league_categories"] = [
    { league_id: "league-demo", category_id: 1 },
    { league_id: "league-demo", category_id: 2 },
    { league_id: "league-demo", category_id: 3 },
    { league_id: "league-mundial", category_id: 8 },
    { league_id: "league-geo", category_id: 9 },
    { league_id: "league-economy", category_id: 10 },
  ];
  const memberIds = ["u-dani", "u-maya", "u-yossi", "u-noa", "u-tom", "u-you"];
  const prevRank: Record<string, number> = {
    "u-dani": 1, "u-maya": 2, "u-yossi": 3, "u-noa": 5, "u-tom": 6, "u-you": 4,
  };
  const league_members: Database["league_members"] = memberIds.map((user_id) => ({
    league_id: "league-demo", user_id, joined_at: now, prev_rank: prevRank[user_id],
  }));
  // Public leagues pre-populated with friends (NOT "אתה").
  const publicMemberIds = ["u-dani", "u-maya", "u-yossi", "u-noa", "u-tom"];
  for (const lid of ["league-mundial", "league-geo", "league-economy"]) {
    for (const user_id of publicMemberIds) {
      league_members.push({ league_id: lid, user_id, joined_at: now });
    }
  }

  // --- Questions ---------------------------------------------------------
  const opt = (id: string, text_he: string) => ({ id, text_he });

  const questions: Question[] = [
    // League-demo resolved (drive leaderboard + the reveal).
    mk("q-r1", "מי ינצח הלילה — לייקרס או סלטיקס?", 1, [opt("a", "לייקרס"), opt("b", "סלטיקס")], -24, -22, -2, "a"),
    mk("q-r2", "מי יודח השבוע מהאח הגדול?", 2, [opt("a", "ליאור"), opt("b", "שירן"), opt("c", "עומר")], -48, -47, -46, "b"),
    mk("q-r3", "האם ירד גשם אתמול בתל אביב?", 3, [opt("a", "כן"), opt("b", "לא")], -72, -71, -70, "a"),
    mk("q-r4", "מי יוביל בריבאונדים הלילה?", 1, [opt("a", "יוקיץ'"), opt("b", "גוברט"), opt("c", "אדבייו")], -96, -95, -94, "a"),
    // League-demo open.
    mk("q-o1", "כמה נקודות יקלע דאנצ'יץ' הערב?", 1, [opt("a", "פחות מ-25"), opt("b", "בין 25 ל-34"), opt("c", "35 ומעלה")], -3, 6, null, null),
    mk("q-o2", "מי יזכה בחסינות השבוע באח הגדול?", 2, [opt("a", "רותם"), opt("b", "אלון"), opt("c", "דנה")], -3, 30, null, null),
    mk("q-o3", "מה תהיה הטמפרטורה המקסימלית מחר בירושלים?", 3, [opt("a", "מתחת ל-20°"), opt("b", "בין 20° ל-25°"), opt("c", "מעל 25°")], -1, 20, null, null),

    // Public: המונדיאל (cat 8).
    mk("q-mr1", "מי ניצחה במשחק הגדול אתמול?", 8, [opt("a", "ארגנטינה"), opt("b", "גרמניה"), opt("c", "ברזיל")], -72, -71, -70, "a"),
    mk("q-mo1", "מי תעלה לשמינית הגמר מהמשחק הערב?", 8, [opt("a", "ספרד"), opt("b", "אנגליה"), opt("c", "תיקו במשחק")], -2, 8, null, null),
    mk("q-mo2", "כמה גולים יהיו במשחק הלילה?", 8, [opt("a", "0-1"), opt("b", "2-3"), opt("c", "4 ומעלה")], -2, 11, null, null),

    // Public: ביטחון וגיאופוליטיקה (cat 9).
    mk("q-gr1", "האם הוארך הסכם הפסקת האש בשבוע שעבר?", 9, [opt("a", "כן"), opt("b", "לא")], -72, -71, -70, "a"),
    mk("q-go1", "האם מחיר חבית נפט יעבור 90$ עד סוף החודש?", 9, [opt("a", "כן"), opt("b", "לא")], -2, 26, null, null),
    mk("q-go2", "כמה מדינות יצטרפו לברית ההגנה החדשה השנה?", 9, [opt("a", "אף אחת"), opt("b", "1-2"), opt("c", "3 ומעלה")], -2, 30, null, null),

    // Public: כלכלה (cat 10).
    mk("q-er1", "האם מדד המחירים לצרכן עלה החודש?", 10, [opt("a", "כן"), opt("b", "לא")], -72, -71, -70, "a"),
    mk("q-eo1", "האם הבורסה בת״א תסגור היום בירוק?", 10, [opt("a", "כן"), opt("b", "לא")], -2, 7, null, null),
    mk("q-eo2", "מה תעשה ריבית בנק ישראל בהחלטה הקרובה?", 10, [opt("a", "תעלה"), opt("b", "תרד"), opt("c", "תישאר")], -2, 40, null, null),

    // ===== Prediction market questions (is_market) =====
    mk("q-mk1", "האם בנק ישראל יוריד את הריבית בהחלטה הקרובה?", 10, [opt("a", "כן, תרד"), opt("b", "לא, תישאר")], -2, 24, null, null, true),
    mk("q-mk2", "מי יוביל בסקרים בסוף החודש?", 9, [opt("a", "גוש א׳"), opt("b", "גוש ב׳"), opt("c", "צמוד מדי")], -2, 48, null, null, true),
    mk("q-mk3", "מי יזכה באליפות ה-NBA העונה?", 1, [opt("a", "סלטיקס"), opt("b", "נאגטס"), opt("c", "קבוצה אחרת")], -3, 72, null, null, true),
    mk("q-mk4", "האם הדולר עבר 3.80 ש״ח החודש?", 4, [opt("a", "כן"), opt("b", "לא")], -48, -25, -24, "a", true),
  ];

  // --- Votes -------------------------------------------------------------
  const resolvedPicks: Record<string, Record<string, string>> = {
    "q-r1": { "u-dani": "a", "u-maya": "a", "u-yossi": "a", "u-noa": "b", "u-tom": "b", "u-you": "a" },
    "q-r2": { "u-dani": "b", "u-maya": "b", "u-yossi": "a", "u-noa": "a", "u-tom": "c", "u-you": "c" },
    "q-r3": { "u-dani": "a", "u-maya": "a", "u-yossi": "a", "u-noa": "b", "u-tom": "b", "u-you": "a" },
    "q-r4": { "u-dani": "a", "u-maya": "b", "u-yossi": "b", "u-noa": "a", "u-tom": "b", "u-you": "b" },
  };
  const openPicks: Record<string, Record<string, string>> = {
    "q-o1": { "u-dani": "b", "u-maya": "c", "u-yossi": "a", "u-noa": "b", "u-tom": "c" },
    "q-o2": { "u-dani": "a", "u-maya": "b", "u-yossi": "c", "u-noa": "a", "u-tom": "b", "u-you": "b" },
    "q-o3": { "u-dani": "b", "u-maya": "b", "u-yossi": "c", "u-noa": "a", "u-tom": "a" },
  };
  const mundialPicks: Record<string, Record<string, string>> = {
    "q-mr1": { "u-dani": "a", "u-maya": "a", "u-yossi": "b", "u-noa": "a", "u-tom": "c" },
    "q-mo1": { "u-dani": "a", "u-maya": "b", "u-yossi": "a", "u-noa": "c", "u-tom": "a" },
    "q-mo2": { "u-dani": "b", "u-maya": "b", "u-yossi": "c", "u-noa": "a", "u-tom": "b" },
  };
  const geoPicks: Record<string, Record<string, string>> = {
    "q-gr1": { "u-dani": "a", "u-maya": "b", "u-yossi": "a", "u-noa": "a", "u-tom": "b" },
    "q-go1": { "u-dani": "a", "u-maya": "a", "u-yossi": "b", "u-noa": "a", "u-tom": "b" },
    "q-go2": { "u-dani": "b", "u-maya": "a", "u-yossi": "a", "u-noa": "b", "u-tom": "a" },
  };
  const economyPicks: Record<string, Record<string, string>> = {
    "q-er1": { "u-dani": "a", "u-maya": "a", "u-yossi": "b", "u-noa": "a", "u-tom": "b" },
    "q-eo1": { "u-dani": "a", "u-maya": "b", "u-yossi": "a", "u-noa": "a", "u-tom": "b" },
    "q-eo2": { "u-dani": "c", "u-maya": "a", "u-yossi": "b", "u-noa": "c", "u-tom": "a" },
  };

  const qById = new Map(questions.map((q) => [q.id, q]));
  const votes: Vote[] = [];
  const addVotes = (table: Record<string, Record<string, string>>, leagueId = "league-demo") => {
    for (const [qid, picks] of Object.entries(table)) {
      const q = qById.get(qid)!;
      for (const [uid, optionId] of Object.entries(picks)) {
        const resolved = q.status === "resolved";
        const isCorrect = resolved ? optionId === q.correct_option_id : null;
        votes.push({
          id: `v-${leagueId}-${qid}-${uid}`,
          user_id: uid, question_id: qid, option_id: optionId, league_id: leagueId,
          is_correct: isCorrect, points_awarded: isCorrect ? POINTS_CORRECT : 0, voted_at: q.opens_at,
        });
      }
    }
  };
  addVotes(resolvedPicks);
  addVotes(openPicks);
  addVotes(mundialPicks, "league-mundial");
  addVotes(geoPicks, "league-geo");
  addVotes(economyPicks, "league-economy");

  // --- Market bets -------------------------------------------------------
  // q-mk1: 9 bettors (≥8 → odds revealed; "אתה" left out so they can bet live).
  // q-mk2: 5 bettors (<8 → "ממתין לניחושים").
  // q-mk3: 8 bettors incl "אתה" (revealed; shows a locked bet).
  // q-mk4: resolved — "אתה" bet on the winning option for the history view.
  const marketBetTable: Record<string, Record<string, [string, number]>> = {
    "q-mk1": {
      "u-dani": ["a", 50], "u-maya": ["b", 30], "u-yossi": ["a", 80], "u-noa": ["b", 20],
      "u-tom": ["a", 40], "u-ron": ["a", 100], "u-gal": ["b", 15], "u-liat": ["a", 60], "u-eden": ["b", 25],
    },
    "q-mk2": {
      "u-dani": ["b", 40], "u-maya": ["a", 30], "u-yossi": ["c", 20], "u-noa": ["a", 25], "u-tom": ["b", 10],
    },
    "q-mk3": {
      "u-dani": ["a", 30], "u-maya": ["b", 40], "u-yossi": ["c", 20], "u-noa": ["a", 50],
      "u-tom": ["b", 25], "u-ron": ["c", 35], "u-gal": ["a", 15], "u-you": ["b", 30],
    },
    "q-mk4": {
      "u-dani": ["a", 40], "u-maya": ["b", 30], "u-yossi": ["a", 20], "u-noa": ["b", 25],
      "u-tom": ["a", 15], "u-ron": ["b", 50], "u-you": ["a", 30],
    },
  };
  const market_bets: MarketBet[] = [];
  for (const [qid, picks] of Object.entries(marketBetTable)) {
    const q = qById.get(qid)!;
    for (const [uid, [optionId, coins]] of Object.entries(picks)) {
      market_bets.push({
        id: `mb-${qid}-${uid}`, user_id: uid, question_id: qid,
        option_id: optionId, coins_bet: coins, created_at: q.opens_at,
      });
    }
  }

  return { users, categories, leagues, league_categories, league_members, questions, votes, market_bets, question_likes: [], market_trades: [], opinion_posts: [], opinion_post_likes: [], question_comments: [], push_subscriptions: [] };
}

/** Build a question with times expressed as hours relative to now. */
function mk(
  id: string,
  text_he: string,
  category_id: number,
  options: { id: string; text_he: string }[],
  opensH: number,
  closesH: number,
  resolvesH: number | null,
  correct_option_id: string | null,
  isMarket = false,
): Question {
  const resolved = resolvesH !== null;
  return {
    id, text_he, category_id, options,
    opens_at: isoFromNow(opensH),
    closes_at: isoFromNow(closesH),
    resolves_at: resolved ? isoFromNow(resolvesH!) : null,
    correct_option_id: resolved ? correct_option_id : null,
    status: resolved ? "resolved" : "open",
    created_at: isoFromNow(opensH - 12),
    is_market: isMarket,
  };
}
