// XP & levels ("רמות") — the permanent progress track, separate from צ׳קלים.
//
// Coins (צ׳קלים) are the *skill* currency: you win or lose them on predictions.
// XP is the *activity* track: it only ever grows, so even a player on a cold
// streak keeps levelling up and feels like they're getting somewhere. This file
// is pure math (no DB) — the XP total itself is derived from recorded activity
// in lib/data.ts (userXp), so it can never be "spent" or clobbered.

// XP needed to go FROM level L TO L+1 grows linearly: 25·L. So the cumulative XP
// to *reach* level L is 25·(L-1)·L/2 — a gentle quadratic that paces a daily
// player to ~level 5 in a week, ~level 10 in a month, level 50 as a long grind.
const XP_STEP = 25;

/** Cumulative XP required to reach `level` (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  const L = Math.max(1, Math.floor(level));
  return (XP_STEP * (L - 1) * L) / 2;
}

/** Highest level a given XP total has reached (inverse of xpForLevel). */
export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  // Invert 12.5·(L²−L) ≤ xp  →  L ≤ (1 + √(1 + 8·xp/25)) / 2.
  let L = Math.floor((1 + Math.sqrt(1 + (8 * xp) / XP_STEP)) / 2);
  if (L < 1) L = 1;
  while (xpForLevel(L + 1) <= xp) L++; // guard against float rounding at the edges
  while (xpForLevel(L) > xp) L--;
  return L;
}

// Named tiers — the status ladder. Each spans a level range and carries an emoji
// and an avatar-frame ("מסגרת") color that upgrades as you climb:
// bronze → silver (10) → gold (20) → fire (30) → legendary (50).
export interface Tier {
  title: string;
  emoji: string;
  ring: string; // solid frame color (fallback)
  ringGradient?: string; // richer frame gradient for the top tiers
}

// Each tier gets its own distinct hue so the level chip reads at a glance:
// slate → green → sky → gold → fire → legendary-purple.
const TIERS: { min: number; tier: Tier }[] = [
  { min: 1, tier: { title: "חדש בזירה", emoji: "🐣", ring: "#94A3B8" } },   // slate
  { min: 5, tier: { title: "מנחש פעיל", emoji: "🎯", ring: "#34D399" } },   // green
  { min: 10, tier: { title: "חד עין", emoji: "👁️", ring: "#38BDF8" } },     // sky
  { min: 20, tier: { title: "נביא מתקדם", emoji: "🔮", ring: "#FBBF24" } }, // gold
  {
    min: 30,
    tier: { title: "אשף תחזיות", emoji: "🧙", ring: "#FF5722", ringGradient: "linear-gradient(135deg,#FF7A18,#FF3D00)" }, // fire
  },
  {
    min: 50,
    tier: { title: "אגדה בליגה", emoji: "👑", ring: "#A855F7", ringGradient: "linear-gradient(135deg,#FFD54A,#FF4FA3,#8B5CF6)" }, // legendary
  },
];

/** The tier (title / emoji / frame) for a given level. */
export function tierFor(level: number): Tier {
  let out = TIERS[0].tier;
  for (const t of TIERS) if (level >= t.min) out = t.tier;
  return out;
}

export interface LevelInfo extends Tier {
  xp: number;
  level: number;
  floor: number; // cumulative XP at the start of this level
  nextAt: number; // cumulative XP at the next level
  intoLevel: number; // XP earned within the current level
  span: number; // XP that spans the current level (nextAt − floor)
  toNext: number; // XP remaining to the next level
  progress: number; // 0–100 within the current level
}

/** Everything the UI needs to render a level: number, tier, and progress bar. */
export function levelInfo(xp: number): LevelInfo {
  const x = Math.max(0, Math.floor(xp));
  const level = levelForXp(x);
  const floor = xpForLevel(level);
  const nextAt = xpForLevel(level + 1);
  const span = nextAt - floor;
  const intoLevel = x - floor;
  return {
    ...tierFor(level),
    xp: x,
    level,
    floor,
    nextAt,
    intoLevel,
    span,
    toNext: Math.max(0, nextAt - x),
    progress: span > 0 ? Math.min(100, Math.round((intoLevel / span) * 100)) : 100,
  };
}

// What each action is worth, kept here so the "how XP works" explainer and the
// derivation in lib/data.ts (userXp) never drift apart.
export const XP_REWARDS = {
  answer: 5, // each distinct question you answer
  correct: 10, // each question you got right (on top of the answer XP)
  activeDay: 12, // each day you showed up and played
  leagueCreated: 50, // starting a league
  friendInvited: 30, // each friend who joined a league you created
  trade: 2, // each move in שוק התחזיות
} as const;
