// Shape of the mock data store. Mirrors the six-table schema from the spec,
// stored as a single JSON file (see lib/db.ts). When this alpha graduates to
// Supabase, these types map 1:1 onto Postgres tables.

export type QuestionStatus =
  | "draft"
  | "open"
  | "closed"
  | "resolved"
  | "cancelled";

export interface User {
  id: string;
  display_name: string;
  email: string; // used only to match the hardcoded admin + ban-by-email
  avatar_color: string; // deterministic color for the initials avatar
  banned: boolean;
  last_results_seen_at: string; // ISO; drives the /today results banner
  created_at: string;
  // Daily-streak mechanic (incremented on the first vote of the day, any league)
  current_streak: number;
  longest_streak: number;
  last_vote_date: string | null; // Jerusalem date key "Y-M-D"
  streak_freezes_available: number;
  last_freeze_grant_date: string | null; // Jerusalem date key of last monthly grant
  // Prediction market (beta): play-money balance.
  coins: number;
  // Profile customization.
  banner?: string; // banner preset id (see lib/banners.ts)
  avatar_icon?: string; // chosen emoji "logo" (see lib/avatars.ts); else initials
  last_name_change_at?: string | null; // ISO; gates the monthly rename
  name_changes_used?: number; // renames used (first FREE_NAME_CHANGES are free)
  // Onboarding: false for a fresh "Continue with Google" account until they
  // pick a nickname/banner and enter a league. Undefined = established user.
  onboarded?: boolean;
  // Jerusalem date key of the last daily push reminder (cron dedup). Migration 0022.
  last_push_on?: string | null;
}

// A Web Push subscription (one per device/browser). Migration 0022.
export interface PushSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

export interface Category {
  id: number;
  slug: string;
  name_he: string;
  active: boolean;
  color?: string; // stored accent hex (admin-chosen); falls back to the by-id palette
  // How this category's content behaves (see migration 0012). "backup" categories
  // are evergreen and used to fill a league's day when nothing else has content.
  activity?: "daily" | "event" | "seasonal" | "backup";
}

export interface League {
  id: string;
  name: string;
  creator_id: string;
  invite_code: string; // short, unique, 6 chars
  created_at: string;
  // Public leagues anyone can discover and join from /explore (no invite needed).
  // Private friend leagues leave this undefined/false.
  is_public?: boolean;
}

export interface LeagueCategory {
  league_id: string;
  category_id: number;
}

export interface LeagueMember {
  league_id: string;
  user_id: string;
  joined_at: string;
  // Snapshot of this member's rank taken right before the last resolution, so
  // the leaderboard can show ▲/▼ movement and "you overtook X" drama.
  prev_rank?: number | null;
}

export interface QuestionOption {
  id: string;
  text_he: string;
}

export interface Question {
  id: string;
  text_he: string;
  category_id: number;
  options: QuestionOption[];
  opens_at: string;
  closes_at: string;
  resolves_at: string | null;
  correct_option_id: string | null;
  status: QuestionStatus;
  created_at: string;
  // Beta market question: bet on (parimutuel) instead of voted on in a league.
  is_market?: boolean;
  // How it settles: "external" (admin/agent/real-world) or "consensus"
  // (Evergreen — auto-resolves at close to the option most voters picked).
  resolution?: "external" | "consensus";
  // Opinion (consensus) polls can be scoped to a single league (a manager's
  // poll). NULL/undefined = a global "default" poll shown to leagues that have
  // none of their own. Ignored for scored (external) questions.
  league_id?: string | null;
  // Up to 3 category tags (ordered; the first doubles as category_id). Empty/
  // undefined for questions created before migration 0019.
  tag_ids?: number[];
  // Free-text resolution rules a manager writes (how each outcome wins). Shown
  // in the market's "כללים ופרטים" section. Migration 0020.
  resolve_rules?: string | null;
  // Flag indicating that the automated resolution agent was unsure and referred
  // this question to human/admin supervision. Migration 0023.
  needs_human_resolution?: boolean;
  // How many RETRY_LATER backoff steps the resolver has taken (drives the growing
  // re-check interval; auto-escalates once the schedule is exhausted). Migration 0024.
  resolve_attempts?: number;
  // Sources / short reasoning recorded when the question was settled (audit +
  // shown to players for trust). Migration 0024.
  resolution_evidence?: string | null;
  // Structured hint for a deterministic resolver (weather/crypto), captured at
  // generation time so the agent can settle from a free API instead of a paid
  // web search. NULL for questions without one. Migration 0025.
  resolution_meta?: ResolutionMeta | null;
}

// Structured input for the keyless deterministic resolvers (scripts/resolvers/*).
// Loose by design — each resolver validates the fields it needs and ignores the
// rest, returning null (→ LLM fallback) when anything is missing/unknown.
export interface ResolutionMeta {
  type: string; // "weather" | "crypto_price" | future kinds
  op?: ">" | ">=" | "<" | "<=" | "==" | "!=";
  value?: number;
  date?: string; // YYYY-MM-DD
  location?: string; // weather
  metric?: string; // weather: precipitation | temp_max | temp_min | wind
  coin?: string; // crypto
  currency?: string; // crypto (default usd)
}

export interface MarketBet {
  id: string;
  user_id: string;
  question_id: string;
  option_id: string;
  coins_bet: number;
  created_at: string;
}

export interface Vote {
  id: string;
  user_id: string;
  question_id: string;
  option_id: string;
  league_id: string;
  is_correct: boolean | null;
  points_awarded: number;
  voted_at: string;
}

// A "like" on a שוק התחזיות question (one per user per question).
export interface QuestionLike {
  user_id: string;
  question_id: string;
  created_at: string;
}

// One LMSR buy/sell against the market maker. shares signed (+buy/-sell); cost
// is signed צ׳קלים paid to the AMM (+out/-in); fee always paid.
export interface MarketTrade {
  id: string;
  user_id: string;
  question_id: string;
  option_id: string;
  shares: number;
  cost: number;
  fee: number;
  created_at: string;
}

// A suggestion / feedback message a user sent to the admin.
export interface Feedback {
  id: string;
  user_id: string | null;
  message: string;
  created_at: string;
  resolved: boolean;
}

// A short free-text "opinion / feelings" post on a league's opinion wall.
export interface OpinionPost {
  id: string;
  league_id: string;
  user_id: string | null;
  body: string;
  hidden: boolean; // soft-hidden by moderation / a report
  created_at: string;
}

// One like per user per opinion post (drives "most liked first").
export interface OpinionPostLike {
  post_id: string;
  user_id: string;
  created_at: string;
  // One emoji reaction per user per post (migration 0021). Older rows default ❤️.
  reaction?: string;
}

// A comment on a שוק התחזיות bet (market question).
export interface QuestionComment {
  id: string;
  question_id: string;
  user_id: string | null;
  body: string;
  hidden: boolean;
  created_at: string;
}

export interface Database {
  users: User[];
  categories: Category[];
  leagues: League[];
  league_categories: LeagueCategory[];
  league_members: LeagueMember[];
  questions: Question[];
  votes: Vote[];
  market_bets: MarketBet[];
  question_likes: QuestionLike[];
  market_trades: MarketTrade[];
  opinion_posts: OpinionPost[];
  opinion_post_likes: OpinionPostLike[];
  question_comments: QuestionComment[];
  push_subscriptions: PushSubscription[];
}
