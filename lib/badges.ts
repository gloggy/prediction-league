// Achievement tags ("תגים") players earn through play. Pure definitions + an
// evaluator over a stats bundle (assembled in lib/data.ts → userAchievements).
// The "how" text doubles as the task: locked tags show what to do to earn them.

export interface AchievementStats {
  bestRank: number; // best (lowest) rank across the user's leagues; Infinity if none
  isWeeklyChampion: boolean; // weekly points leader of any league
  isLeagueBrain: boolean; // top accuracy in any league (min resolved)
  rankClimbed: boolean; // improved rank this week in any league
  currentStreak: number;
  longestStreak: number;
  correctCount: number;
  accuracy: number; // overall %, 0..100
  resolvedCount: number;
  totalVotes: number;
  leaguesCount: number;
  coins: number;
  contrarianWins: number; // correct picks chosen by <25% of the league
  braveWin: boolean; // correct when the majority were wrong
  riskLover: boolean; // frequently backs minority options
  broughtFriend: boolean; // created a league others joined
}

export interface BadgeDef {
  id: string;
  emoji: string;
  name: string;
  how: string; // how to earn (shown as the task on locked tags)
  check: (s: AchievementStats) => boolean;
}

export const BADGES: BadgeDef[] = [
  { id: "king", emoji: "🏆", name: "מלך הליגה", how: "מקום ראשון בליגה בסוף שבוע / חודש", check: (s) => s.bestRank === 1 },
  { id: "runnerup", emoji: "🥈", name: "סגן האלוף", how: "מקום שני בליגה", check: (s) => s.bestRank <= 2 },
  { id: "podium", emoji: "🥉", name: "על הפודיום", how: "מקום שלישי בליגה", check: (s) => s.bestRank <= 3 },
  { id: "streak5", emoji: "🔥", name: "רצף חם", how: "5 תחזיות נכונות ברצף", check: (s) => s.longestStreak >= 5 },
  { id: "streak10", emoji: "🔥🔥", name: "בלתי ניתן לעצירה", how: "10 תחזיות נכונות ברצף", check: (s) => s.longestStreak >= 10 },
  { id: "firsthit", emoji: "🎯", name: "בול פגיעה", how: "תחזית נכונה ראשונה", check: (s) => s.correctCount >= 1 },
  { id: "sharp20", emoji: "🎯", name: "חד עין", how: "20 תחזיות נכונות", check: (s) => s.correctCount >= 20 },
  { id: "brain", emoji: "🧠", name: "המוח של הליגה", how: "אחוז הדיוק הכי גבוה בליגה", check: (s) => s.isLeagueBrain },
  { id: "prophet", emoji: "👑", name: "נביא השבוע", how: "הכי הרבה נקודות השבוע", check: (s) => s.isWeeklyChampion },
  { id: "brave", emoji: "💎", name: "תחזית אמיצה", how: "צדק בתחזית שרוב האנשים טעו בה", check: (s) => s.braveWin },
  { id: "contrarian", emoji: "🐺", name: "הולך נגד הזרם", how: "בחר תשובה שפחות מ-25% בחרו — וצדק", check: (s) => s.contrarianWins >= 1 },
  { id: "fast", emoji: "⚡", name: "מהיר החלטה", how: "ענה על הרבה תחזיות", check: (s) => s.totalVotes >= 25 },
  { id: "rising", emoji: "📈", name: "בעלייה", how: "שיפר את הדירוג שלו משמעותית השבוע", check: (s) => s.rankClimbed },
  { id: "rock", emoji: "🛡️", name: "יציב כמו סלע", how: "שומר על דיוק גבוה לאורך זמן", check: (s) => s.accuracy >= 65 && s.resolvedCount >= 20 },
  { id: "risk", emoji: "🎲", name: "אוהב סיכונים", how: "בוחר הרבה תשובות עם סיכוי נמוך", check: (s) => s.riskLover },
  { id: "inviter", emoji: "🤝", name: "חבר מביא חבר", how: "הזמין חברים לאפליקציה", check: (s) => s.broughtFriend },
  { id: "leagueplayer", emoji: "🏟️", name: "שחקן ליגה", how: "השתתף ב-5 ליגות", check: (s) => s.leaguesCount >= 5 },
  { id: "consistent", emoji: "⏰", name: "לא מפספס", how: "שיחק כמה ימים ברצף", check: (s) => s.longestStreak >= 7 },
  { id: "collector", emoji: "💰", name: "אספן צ׳קלים", how: "הגיע לכמות גבוהה של צ׳קלים", check: (s) => s.coins >= 300 },
  // Rare: earned once you've collected most of the others.
  { id: "legend", emoji: "🌟", name: "אגדה מקומית", how: "תג נדיר למשתמשים ממש חזקים", check: () => false },
];

const LEGEND_THRESHOLD = 12; // other tags needed to unlock "אגדה מקומית"

export interface BadgeView extends BadgeDef { earned: boolean }

/** Evaluate every tag for a stats bundle. "Legend" unlocks once enough others are. */
export function evaluateBadges(s: AchievementStats): { badges: BadgeView[]; earnedCount: number } {
  const base = BADGES.filter((b) => b.id !== "legend").map((b) => ({ ...b, earned: b.check(s) }));
  const earnedBase = base.filter((b) => b.earned).length;
  const legendDef = BADGES.find((b) => b.id === "legend")!;
  const legend: BadgeView = { ...legendDef, earned: earnedBase >= LEGEND_THRESHOLD };
  const badges = [...base, legend];
  return { badges, earnedCount: badges.filter((b) => b.earned).length };
}
