// Config for the alpha. Secrets/identity come from env; gameplay tunables below.

// Admins ("מנהלים"): anyone whose Google email is in this allowlist gets the
// /admin dashboard ("לוח הבקרה"). Set ADMIN_EMAIL in the env (comma-separated
// for several admins).
// Server-only — never imported by a client component (env is undefined there).
const ENV_ADMINS = (process.env.ADMIN_EMAIL ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
export const ADMIN_EMAILS: string[] = [
  ...new Set(ENV_ADMINS),
];
export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && ADMIN_EMAILS.includes(email.toLowerCase());
}
// Back-compat single value (older code/scripts referenced one admin email).
export const ADMIN_EMAIL = ENV_ADMINS[0] ?? ADMIN_EMAILS[0] ?? "";

// All server-side date logic runs in this timezone (see lib/time.ts).
export const TZ = "Asia/Jerusalem";

// Points for a correct prediction. Wrong / no vote = 0. That is the whole
// scoring system in v1 — no staking, no multipliers, no pool division.
export const POINTS_CORRECT = 10;

// A league picks between MIN and MAX topic categories (enforced in app code).
export const MIN_CATEGORIES = 3;
export const MAX_CATEGORIES = 6;

// Cap on how many *daily* questions a league shows at once, so the daily view
// stays glanceable (1–4). Weekly questions are shown in their own section and
// aren't capped here.
export const MAX_DAILY_QUESTIONS = 4;

// The global "hot questions" category (שאלות חמות): selectable like any other,
// and used as a fallback so a league always has something to answer when its own
// categories are dry. Slug must match migration 0011.
export const HOT_QUESTIONS_SLUG = "hot";
// Top a league's daily questions up to at least this many, using שאלות חמות.
export const MIN_LEAGUE_DAILY_QUESTIONS = 3;

// Display-name rules. Min/max length are enforced server-side (not just via the
// input's maxLength). A player gets FREE_NAME_CHANGES free renames to settle on
// a name, after which renames are gated to once per NAME_CHANGE_COOLDOWN_DAYS.
export const NAME_MIN_LEN = 2;
export const NAME_MAX_LEN = 20;
export const FREE_NAME_CHANGES = 2;
export const NAME_CHANGE_COOLDOWN_DAYS = 30;

// A league is "most fun" at this size — drives the critical-mass invite engine
// (progress bar + "invite N more" nudges). Not a hard cap; more is always better.
export const MIN_LEAGUE_SIZE = 8;

// --- Prediction market (beta) ---------------------------------------------
// "צ'קלים" (check + שקל) are the market's play-money. Everyone starts equal.
export const CURRENCY_NAME = "צ׳קלים";
export const CURRENCY_NAME_SINGULAR = "צ׳קל";
export const START_COINS = 100;
export const STREAK_COIN_REWARD = 10; // granted on each daily streak tick
export const INVITE_COIN_REWARD = 25; // granted when an invited friend joins

// --- LMSR automated market maker (שוק התחזיות) -----------------------------
// Hanson's Logarithmic Market Scoring Rule. Prices = implied probabilities; a
// winning share settles at 1 צ׳קל. See lib/lmsr.ts.
export const LMSR_B = 60;            // liquidity/depth (bigger = deeper, less slippage)
export const TRADE_FEE_RATE = 0.02;  // 2% fee on every buy/sell (curbs wash trading)
export const MAX_SHARES_PER_TRADE = 100; // per-trade share cap (normal accounts)

// Rate limiting — block high-frequency bot spamming on trade execution.
export const TRADE_MIN_INTERVAL_MS = 1500; // min gap between a user's trades
export const TRADE_MAX_PER_MIN = 12;       // max trades/min (normal accounts)

// New-user guardrails — tighter caps for the first few hours of an account, set
// well above normal human pace so they never bite real players.
export const NEW_USER_HOURS = 3;
export const NEW_USER_MAX_SHARES_PER_TRADE = 20;
export const NEW_USER_MAX_TRADES_PER_MIN = 4;

// Public base URL used inside share cards / invite links. Over LAN this is
// overridden at request time from the incoming request host.
export const APP_NAME = "אמרתי לכם";
export const DEFAULT_ORIGIN = "http://localhost:3000";

// Cookie that holds the mock session (the logged-in user id).
export const SESSION_COOKIE = "amarti_uid";
