import { getDb, genId, genInviteCode } from "./db";
import { createAdminClient } from "./supabase/admin";
import {
  POINTS_CORRECT, MIN_CATEGORIES, MAX_CATEGORIES, isAdminEmail, NAME_CHANGE_COOLDOWN_DAYS,
  NAME_MIN_LEN, NAME_MAX_LEN, FREE_NAME_CHANGES,
  STREAK_COIN_REWARD, HOT_QUESTIONS_SLUG, MIN_LEAGUE_DAILY_QUESTIONS,
  LMSR_B, TRADE_FEE_RATE, MAX_SHARES_PER_TRADE,
  TRADE_MIN_INTERVAL_MS, TRADE_MAX_PER_MIN,
  NEW_USER_HOURS, NEW_USER_MAX_SHARES_PER_TRADE, NEW_USER_MAX_TRADES_PER_MIN,
} from "./constants";
import { lmsrPrices, lmsrTradeCost, lmsrBoundedLoss } from "./lmsr";
import { levelForXp, levelInfo, XP_REWARDS, type LevelInfo } from "./xp";
import { screenText } from "./moderation";
import { OPINION_REACTIONS, DEFAULT_REACTION, isOpinionReaction } from "./reactions";
import { evaluateBadges, type AchievementStats, type BadgeView } from "./badges";
import { bannerById } from "./banners";
import { isAvatarIcon } from "./avatars";
import { jlmParts, jlmWeekStartIso, jlmDateKey, jlmWallClockToUtcIso } from "./time";
import type { Category, Feedback, Database, League, Question, QuestionStatus, ResolutionMeta, User, Vote } from "./types";

// Domain layer. Reads load a single snapshot via getDb() (React-cached per
// request) and compute in memory — the logic is identical to the old JSON store.
// Writes go straight to Supabase through the service-role admin client: read the
// current snapshot, compute the change, then persist the affected rows.

const admin = () => createAdminClient();

/** Atomically change a user's coin balance by `delta` (may be negative), via a
 * Postgres function so concurrent coin changes never clobber each other. Falls
 * back to a (non-atomic) read-modify-write if the function isn't installed yet
 * (see supabase/migrations/0002_coins.sql). */
async function adjustCoins(userId: string, delta: number): Promise<void> {
  if (!delta) return;
  const sb = admin();
  const { error } = await sb.rpc("adjust_coins", { p_user: userId, p_delta: delta });
  if (error) {
    const { data } = await sb.from("users").select("coins").eq("id", userId).maybeSingle();
    if (data) await sb.from("users").update({ coins: (data.coins as number) + delta }).eq("id", userId);
  }
}

// --- Cron / lazy status flips ---------------------------------------------
// A Vercel cron (app/api/cron/tick) flips draft->open at opens_at and
// open->closed at closes_at. Between runs we also flip lazily on read so a
// question's status always reflects the current time. The common case (nothing
// to flip) issues zero writes; we only touch Supabase when a boundary is crossed.
export async function tickStatuses(): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const toOpen: string[] = [];
  const toClose: string[] = [];
  for (const q of db.questions) {
    if (q.status === "draft" && Date.parse(q.opens_at) <= now) {
      q.status = "open"; // mutate the cached snapshot so this request is consistent
      toOpen.push(q.id);
    } else if (q.status === "open" && Date.parse(q.closes_at) <= now) {
      q.status = "closed";
      toClose.push(q.id);
    }
  }
  if (!toOpen.length && !toClose.length) return;
  const sb = admin();
  if (toOpen.length) await sb.from("questions").update({ status: "open" }).in("id", toOpen);
  if (toClose.length) await sb.from("questions").update({ status: "closed" }).in("id", toClose);
}

// --- Categories ------------------------------------------------------------
export async function getCategories(activeOnly = true): Promise<Category[]> {
  const cats = (await getDb()).categories;
  return activeOnly ? cats.filter((c) => c.active) : cats;
}

export async function categoryMap(): Promise<Map<number, Category>> {
  return new Map((await getDb()).categories.map((c) => [c.id, c]));
}

// --- Users -----------------------------------------------------------------
export async function getUser(id: string): Promise<User | undefined> {
  return (await getDb()).users.find((u) => u.id === id);
}

/** id → display name, for labeling rows (e.g. feedback senders). */
export async function userNameMap(): Promise<Map<string, string>> {
  return new Map((await getDb()).users.map((u) => [u.id, u.display_name]));
}

/** Set the display name during onboarding (doesn't count as a rename — it's the
 * first name). Length is clamped/validated server-side. */
export async function setDisplayName(userId: string, name: string): Promise<void> {
  const t = name.trim();
  if (t.length < NAME_MIN_LEN) return;
  await admin().from("users").update({ display_name: t.slice(0, NAME_MAX_LEN) }).eq("id", userId);
}

const NAME_COOLDOWN_MS = NAME_CHANGE_COOLDOWN_DAYS * 86400_000;

/**
 * Whether the user may rename now. Each player gets FREE_NAME_CHANGES free
 * renames to settle on a name; after that, renames are gated to once per
 * NAME_CHANGE_COOLDOWN_DAYS. `freeLeft` drives the profile hint.
 */
export function nameChangeStatus(user: User): { allowed: boolean; nextAt: number | null; freeLeft: number } {
  const used = user.name_changes_used ?? 0;
  if (used < FREE_NAME_CHANGES) {
    return { allowed: true, nextAt: null, freeLeft: FREE_NAME_CHANGES - used };
  }
  const last = user.last_name_change_at ? Date.parse(user.last_name_change_at) : 0;
  const nextAt = last + NAME_COOLDOWN_MS;
  const allowed = Date.now() >= nextAt;
  return { allowed, nextAt: allowed ? null : nextAt, freeLeft: 0 };
}

/** Rename a user, honoring length limits + the free-then-monthly policy. */
export async function updateUserName(userId: string, name: string): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const u = db.users.find((x) => x.id === userId);
  if (!u) return { ok: false, error: "missing" };
  const trimmed = name.trim();
  if (trimmed.length < NAME_MIN_LEN) return { ok: false, error: "short" };
  if (trimmed.length > NAME_MAX_LEN) return { ok: false, error: "long" };
  if (trimmed === u.display_name) return { ok: false, error: "same" };
  if (!nameChangeStatus(u).allowed) return { ok: false, error: "cooldown" };
  const sb = admin();
  const now = new Date().toISOString();
  const upd = await sb.from("users")
    .update({
      display_name: trimmed.slice(0, NAME_MAX_LEN),
      last_name_change_at: now,
      name_changes_used: (u.name_changes_used ?? 0) + 1,
    })
    .eq("id", userId);
  // If the name_changes_used column doesn't exist yet (migration 0005 not run),
  // still apply the rename so the feature degrades gracefully.
  if (upd.error) {
    await sb.from("users")
      .update({ display_name: trimmed.slice(0, NAME_MAX_LEN), last_name_change_at: now })
      .eq("id", userId);
  }
  return { ok: true };
}

/** Set the user's profile banner (validated against the preset set). */
export async function updateUserBanner(userId: string, bannerId: string): Promise<void> {
  await admin().from("users").update({ banner: bannerById(bannerId).id }).eq("id", userId);
}

/** Set the user's avatar "logo" emoji ("none" resets to initials). */
export async function updateUserAvatar(userId: string, icon: string): Promise<void> {
  if (icon === "none") {
    await admin().from("users").update({ avatar_icon: null }).eq("id", userId);
  } else if (isAvatarIcon(icon)) {
    await admin().from("users").update({ avatar_icon: icon }).eq("id", userId);
  }
}

export async function banUserByEmail(email: string): Promise<boolean> {
  const db = await getDb();
  const u = db.users.find((x) => (x.email ?? "").toLowerCase() === email.trim().toLowerCase());
  if (!u) return false;
  await admin().from("users").update({ banned: true }).eq("id", u.id);
  return true;
}

// --- Leagues ---------------------------------------------------------------
export async function getLeague(id: string): Promise<League | undefined> {
  return (await getDb()).leagues.find((l) => l.id === id);
}

export async function getLeagueByCode(code: string): Promise<League | undefined> {
  return (await getDb()).leagues.find((l) => l.invite_code.toUpperCase() === code.toUpperCase());
}

export async function getUserLeagues(userId: string): Promise<League[]> {
  const db = await getDb();
  const ids = new Set(db.league_members.filter((m) => m.user_id === userId).map((m) => m.league_id));
  return db.leagues.filter((l) => ids.has(l.id));
}

/** The open, anyone-can-join leagues shown on /explore (e.g. המונדיאל). */
export async function getPublicLeagues(): Promise<League[]> {
  return (await getDb()).leagues.filter((l) => l.is_public);
}

export async function isMember(leagueId: string, userId: string): Promise<boolean> {
  return (await getDb()).league_members.some((m) => m.league_id === leagueId && m.user_id === userId);
}

export async function getLeagueCategories(leagueId: string): Promise<Category[]> {
  const db = await getDb();
  const ids = db.league_categories.filter((lc) => lc.league_id === leagueId).map((lc) => lc.category_id);
  return db.categories.filter((c) => ids.includes(c.id));
}

export async function getLeagueMembers(leagueId: string): Promise<User[]> {
  const db = await getDb();
  const ids = db.league_members.filter((m) => m.league_id === leagueId).map((m) => m.user_id);
  return db.users.filter((u) => ids.includes(u.id));
}

/** Has anyone cast a vote in this league yet? Gates category editing. */
export async function leagueHasVotes(leagueId: string): Promise<boolean> {
  return (await getDb()).votes.some((v) => v.league_id === leagueId);
}

export async function createLeague(name: string, categoryIds: number[], creatorId: string): Promise<League> {
  const cats = [...new Set(categoryIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX_CATEGORIES);
  const league: League = {
    id: genId(),
    name: name.trim() || "הליגה שלי",
    creator_id: creatorId,
    invite_code: await genInviteCode(),
    created_at: new Date().toISOString(),
    is_public: false,
  };
  const sb = admin();
  await sb.from("leagues").insert(league);
  if (cats.length) {
    await sb.from("league_categories").insert(cats.map((cid) => ({ league_id: league.id, category_id: cid })));
  }
  await sb.from("league_members").insert({ league_id: league.id, user_id: creatorId, joined_at: new Date().toISOString() });
  await sb.from("users").update({ onboarded: true }).eq("id", creatorId); // creating a league completes onboarding
  return league;
}

/** Creator-only edit. Categories can change only before any votes are cast. */
export async function updateLeague(leagueId: string, name: string, categoryIds: number[]): Promise<void> {
  const db = await getDb();
  const league = db.leagues.find((l) => l.id === leagueId);
  if (!league) return;
  const sb = admin();
  // Keep the old name if the new one is too short; clamp length.
  const trimmed = name.trim();
  const newName = (trimmed.length >= 2 ? trimmed : league.name).slice(0, 32);
  await sb.from("leagues").update({ name: newName }).eq("id", leagueId);
  const hasVotes = db.votes.some((v) => v.league_id === leagueId);
  const newCats = [...new Set(categoryIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX_CATEGORIES);
  // Only touch categories before any votes — and only with a valid selection
  // (a too-small selection is ignored, keeping the existing categories).
  if (!hasVotes && newCats.length >= MIN_CATEGORIES) {
    await sb.from("league_categories").delete().eq("league_id", leagueId);
    await sb.from("league_categories").insert(newCats.map((cid) => ({ league_id: leagueId, category_id: cid })));
  }
}

export async function joinLeague(leagueId: string, userId: string): Promise<void> {
  const db = await getDb();
  if (db.league_members.some((m) => m.league_id === leagueId && m.user_id === userId)) return;
  const sb = admin();
  await sb.from("league_members").insert({ league_id: leagueId, user_id: userId, joined_at: new Date().toISOString() });
  await sb.from("users").update({ onboarded: true }).eq("id", userId); // entering a league completes onboarding
}

// --- Questions & voting ----------------------------------------------------
export async function getQuestion(id: string): Promise<Question | undefined> {
  return (await getDb()).questions.find((q) => q.id === id);
}

/** Open questions a league should see: status 'open' and in the league's
 * categories. Market questions live only in the שוק tab, never in leagues. */
export async function getOpenQuestionsForLeague(leagueId: string): Promise<Question[]> {
  await tickStatuses();
  await resolveDueConsensusQuestions(); // settle any Evergreen questions that just closed
  const db = await getDb();
  const catIds = new Set((await getLeagueCategories(leagueId)).map((c) => c.id));
  const byCloses = (a: Question, b: Question) => Date.parse(a.closes_at) - Date.parse(b.closes_at);
  // Opinion ("consensus") polls are NOT part of a league's scored questions — they
  // live in the always-on "דעת קהל" section (getOpenOpinionQuestions), independent
  // of any league. Here we only consider real-event (external) questions.
  const openNonMarket = db.questions.filter((q) => q.status === "open" && !q.is_market && q.resolution !== "consensus");

  const own = openNonMarket.filter((q) => catIds.has(q.category_id)).sort(byCloses);

  // Only DAILY-window questions count toward the "always something to answer"
  // threshold — a league sitting on always-open weekly questions shouldn't
  // suppress the daily fallback.
  const WEEKLY_WINDOW_MS = 4 * 86_400_000;
  const isDaily = (q: Question) => Date.parse(q.closes_at) - Date.parse(q.opens_at) < WEEKLY_WINDOW_MS;
  const ownDailyCount = own.filter(isDaily).length;

  // Fallback: if the league's own DAILY questions are dry, top up from the
  // evergreen "backup" categories (שאלות חמות, זה או זה, …) with daily-window
  // questions so there's always something to answer today.
  if (ownDailyCount < MIN_LEAGUE_DAILY_QUESTIONS) {
    const backupIds = new Set(
      db.categories
        .filter((c) => c.active !== false && c.activity === "backup" && !catIds.has(c.id))
        .map((c) => c.id),
    );
    // Pre-0012 fallback: if no category is tagged backup yet, use the hot slug.
    if (backupIds.size === 0) {
      const hot = db.categories.find((c) => c.slug === HOT_QUESTIONS_SLUG && c.active !== false);
      if (hot && !catIds.has(hot.id)) backupIds.add(hot.id);
    }
    if (backupIds.size) {
      const need = MIN_LEAGUE_DAILY_QUESTIONS - ownDailyCount;
      const fill = openNonMarket.filter((q) => backupIds.has(q.category_id) && isDaily(q)).sort(byCloses).slice(0, need);
      return own.concat(fill);
    }
  }
  return own;
}

/** Open opinion (consensus) polls for the "💬 דעת קהל" section. Per-league: a
 * league's own manager polls take priority; if it has none, fall back to the
 * global "default" pool (league_id NULL). Soonest-closing first. */
export interface OpinionGroups {
  /** Polls the league's own manager created (the "from users" set). */
  fromUsers: Question[];
  /** Global default polls, scoped to the league's chosen categories. */
  general: Question[];
}

/** Opinion ("consensus") polls for a league, split into the league's own polls
 * and the global defaults. The defaults are filtered to the league's CHOSEN
 * categories — so a sports league sees sports opinion polls, not random ones (a
 * poll matches if its primary category or any tag is one the league picked). If
 * nothing matches (no default exists in those categories yet), it falls back to
 * all defaults so the section is never empty. */
export async function getOpinionQuestionsGrouped(leagueId: string, perGroup = 3): Promise<OpinionGroups> {
  await tickStatuses();
  await resolveDueConsensusQuestions();
  const db = await getDb();
  const open = db.questions
    .filter((q) => q.status === "open" && !q.is_market && q.resolution === "consensus")
    .sort((a, b) => Date.parse(a.closes_at) - Date.parse(b.closes_at));

  const fromUsers = open.filter((q) => q.league_id === leagueId);

  const leagueCats = new Set((await getLeagueCategories(leagueId)).map((c) => c.id));
  const globals = open.filter((q) => q.league_id == null); // == null → null or column-missing
  const inLeagueCats = (q: Question) =>
    leagueCats.has(q.category_id) || (q.tag_ids ?? []).some((id) => leagueCats.has(id));
  // Strictly category-matched: a sports league should never be shown "קפה או תה".
  // (Previously this fell back to ALL globals when nothing matched — that's the
  // off-topic bleed we're removing. If a league has no on-topic poll yet, its
  // "general" set is simply empty until one is seeded for its categories.)
  const general = globals.filter(inLeagueCats).slice(0, perGroup);

  return { fromUsers: fromUsers.slice(0, perGroup), general };
}

/** Combined open opinion polls for a league (own + category-scoped defaults) —
 * used for counts/teasers. See getOpinionQuestionsGrouped for the split. */
export async function getOpenOpinionQuestions(leagueId: string, limit = 3): Promise<Question[]> {
  const { fromUsers, general } = await getOpinionQuestionsGrouped(leagueId, limit);
  return [...fromUsers, ...general].slice(0, limit);
}

/** A league manager creates an opinion poll for their league (consensus —
 * auto-resolves at close to the crowd's pick). Creator-only; text + options are
 * screened for profanity. */
export async function createLeagueOpinionQuestion(input: {
  creatorId: string; leagueId: string; text: string; options: string[]; durationDays: number; categoryIds?: number[];
}): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const league = db.leagues.find((l) => l.id === input.leagueId);
  if (!league) return { ok: false, error: "missing" };
  if (league.creator_id !== input.creatorId) return { ok: false, error: "forbidden" };
  const text = input.text.trim();
  const opts = input.options.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  if (text.length < 4) return { ok: false, error: "short" };
  if (opts.length < 2) return { ok: false, error: "options" };
  if (!screenText(text, { maxLen: 120 }).ok) return { ok: false, error: "profanity" };
  for (const o of opts) if (!screenText(o, { maxLen: 40 }).ok) return { ok: false, error: "profanity" };
  const days = [1, 3, 7].includes(input.durationDays) ? input.durationDays : 3;
  // Tags: the manager picks a theme group, then up to 3 categories from it
  // (ordered — the first doubles as the primary category_id). Anything invalid
  // is dropped; with none left, fall back to "כללי" (general), else the
  // league's first category, else any active one.
  const active = db.categories.filter((c) => c.active);
  const tagIds = [...new Set(input.categoryIds ?? [])]
    .filter((id) => active.some((c) => c.id === id))
    .slice(0, 3);
  const general = active.find((c) => c.slug === "general");
  const lcats = db.league_categories.filter((lc) => lc.league_id === input.leagueId).map((lc) => lc.category_id);
  const categoryId = tagIds[0] ?? general?.id ?? lcats[0] ?? active[0]?.id;
  if (categoryId == null) return { ok: false, error: "category" };
  const now = Date.now();
  const q: Question = {
    id: genId(),
    text_he: text,
    category_id: categoryId,
    options: opts.map((t, i) => ({ id: `o${i + 1}`, text_he: t })),
    opens_at: new Date(now).toISOString(),
    closes_at: new Date(now + days * 86400_000).toISOString(),
    resolves_at: null,
    correct_option_id: null,
    status: "open",
    created_at: new Date().toISOString(),
    is_market: false,
    resolution: "consensus",
    league_id: input.leagueId,
    tag_ids: tagIds.length ? tagIds : [categoryId],
  };
  let { error } = await admin().from("questions").insert(q);
  if (error) {
    // Migration 0019 (tag_ids) not run yet — insert without it so managers can
    // still publish polls.
    const { tag_ids: _drop, ...legacy } = q;
    ({ error } = await admin().from("questions").insert(legacy));
  }
  return { ok: !error, error: error ? "db" : undefined };
}

/** A league manager removes one of their league's own opinion polls (cancels it
 * → drops off the open list). Creator-only, and only league-scoped polls — never
 * the global defaults. */
export async function cancelLeagueOpinionQuestion(userId: string, questionId: string): Promise<{ ok: boolean }> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || q.resolution !== "consensus" || !q.league_id) return { ok: false };
  const league = db.leagues.find((l) => l.id === q.league_id);
  if (!league || league.creator_id !== userId) return { ok: false };
  const { error } = await admin().from("questions").update({ status: "cancelled" }).eq("id", questionId);
  return { ok: !error };
}

// --- Opinion wall (free-text "מה אומרים?") ---------------------------------

export interface OpinionPostView {
  id: string;
  body: string;
  authorName: string;
  authorColor: string;
  authorIcon?: string;
  authorLevel: number;
  isMine: boolean;
  reactions: { emoji: string; count: number }[]; // per-emoji tallies (count > 0)
  myReaction: string | null; // the viewer's chosen emoji, or null
  reactionCount: number; // total reactions (drives "most loved" ordering)
  createdAt: string;
}
export interface OpinionWallData { top: OpinionPostView[]; rest: OpinionPostView[]; total: number }

/** A league's opinion wall: most-liked posts on top (up to 3, likes > 0), then
 * the rest newest-first. Each post carries its author's level + the viewer's
 * like state. */
export async function leagueOpinionPosts(leagueId: string, userId: string): Promise<OpinionWallData> {
  const db = await getDb();
  // Per-post: per-emoji tally + the viewer's own reaction.
  const byPost = new Map<string, { counts: Map<string, number>; mine: string | null }>();
  for (const l of db.opinion_post_likes) {
    const e = byPost.get(l.post_id) ?? { counts: new Map(), mine: null };
    const emoji = l.reaction ?? DEFAULT_REACTION;
    e.counts.set(emoji, (e.counts.get(emoji) ?? 0) + 1);
    if (l.user_id === userId) e.mine = emoji;
    byPost.set(l.post_id, e);
  }
  const users = new Map(db.users.map((u) => [u.id, u]));
  const views: OpinionPostView[] = db.opinion_posts
    .filter((p) => p.league_id === leagueId && !p.hidden)
    .map((p) => {
      const u = p.user_id ? users.get(p.user_id) : undefined;
      const agg = byPost.get(p.id);
      // Keep the palette's order for a stable reaction row.
      const reactions = OPINION_REACTIONS
        .map((emoji) => ({ emoji, count: agg?.counts.get(emoji) ?? 0 }))
        .filter((r) => r.count > 0);
      const reactionCount = reactions.reduce((s, r) => s + r.count, 0);
      return {
        id: p.id,
        body: p.body,
        authorName: u?.display_name ?? "משתתף",
        authorColor: u?.avatar_color ?? "#6C5CE7",
        authorIcon: u?.avatar_icon,
        authorLevel: u ? levelForXp(computeUserXp(db, u.id).xp) : 1,
        isMine: !!userId && p.user_id === userId,
        reactions,
        myReaction: agg?.mine ?? null,
        reactionCount,
        createdAt: p.created_at,
      };
    });
  const byLikes = [...views].sort((a, b) => b.reactionCount - a.reactionCount || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const top = byLikes.filter((v) => v.reactionCount > 0).slice(0, 3);
  const topIds = new Set(top.map((v) => v.id));
  const rest = views
    .filter((v) => !topIds.has(v.id))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { top, rest, total: views.length };
}

/** Post a short opinion to a league's wall. Members only; screened for
 * profanity (returns the screen reason so the UI can explain a block). */
export async function createOpinionPost(userId: string, leagueId: string, body: string): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const me = db.users.find((u) => u.id === userId);
  if (!me || me.banned) return { ok: false, error: "forbidden" };
  if (!db.league_members.some((m) => m.league_id === leagueId && m.user_id === userId)) return { ok: false, error: "forbidden" };
  const screen = screenText(body, { maxLen: 280 });
  if (!screen.ok) return { ok: false, error: screen.reason };
  const { error } = await admin().from("opinion_posts").insert({
    id: genId(), league_id: leagueId, user_id: userId, body: body.trim().slice(0, 280),
    hidden: false, created_at: new Date().toISOString(),
  });
  return { ok: !error, error: error ? "db" : undefined };
}

/** Toggle a like on an opinion post. Returns the new state + count (optimistic). */
export interface OpinionReactResult {
  reactions: { emoji: string; count: number }[];
  myReaction: string | null;
  reactionCount: number;
}

/** Set / change / remove the viewer's emoji reaction on an opinion post. Tapping
 * the same emoji again clears it; a different emoji replaces it (one reaction per
 * user per post). Members-only; emoji must be from the fixed palette. */
export async function reactToOpinion(userId: string, postId: string, emoji: string): Promise<OpinionReactResult> {
  const db = await getDb();
  const empty: OpinionReactResult = { reactions: [], myReaction: null, reactionCount: 0 };
  const post = db.opinion_posts.find((p) => p.id === postId);
  if (!post || post.hidden || !isOpinionReaction(emoji)) return empty;
  if (!db.league_members.some((m) => m.league_id === post.league_id && m.user_id === userId)) return empty;

  const rows = db.opinion_post_likes.filter((l) => l.post_id === postId);
  const mine = rows.find((l) => l.user_id === userId);
  const sb = admin();
  let myReaction: string | null;
  if (mine && (mine.reaction ?? DEFAULT_REACTION) === emoji) {
    await sb.from("opinion_post_likes").delete().eq("post_id", postId).eq("user_id", userId);
    myReaction = null;
  } else if (mine) {
    let { error } = await sb.from("opinion_post_likes").update({ reaction: emoji }).eq("post_id", postId).eq("user_id", userId);
    if (error) error = null; // migration 0021 not run — keep the existing reaction
    myReaction = emoji;
  } else {
    let { error } = await sb.from("opinion_post_likes").insert({ post_id: postId, user_id: userId, reaction: emoji, created_at: new Date().toISOString() });
    if (error) {
      // Migration 0021 not run — fall back to a plain like row (defaults to ❤️).
      await sb.from("opinion_post_likes").insert({ post_id: postId, user_id: userId, created_at: new Date().toISOString() });
    }
    myReaction = emoji;
  }

  // Recompute the tally from the snapshot, swapping in the viewer's new choice.
  const counts = new Map<string, number>();
  for (const l of rows) {
    if (l.user_id === userId) continue;
    const e = l.reaction ?? DEFAULT_REACTION;
    counts.set(e, (counts.get(e) ?? 0) + 1);
  }
  if (myReaction) counts.set(myReaction, (counts.get(myReaction) ?? 0) + 1);
  const reactions = OPINION_REACTIONS
    .map((emoji) => ({ emoji, count: counts.get(emoji) ?? 0 }))
    .filter((r) => r.count > 0);
  return { reactions, myReaction, reactionCount: reactions.reduce((s, r) => s + r.count, 0) };
}

// --- Push notifications (daily reminder + streak save) ---------------------

/** Store a browser's Web Push subscription (one row per endpoint/device). */
export async function savePushSubscription(
  userId: string,
  sub: { endpoint: string; p256dh: string; auth: string },
): Promise<void> {
  const sb = admin();
  await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sb.from("push_subscriptions").insert({
    id: genId(),
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: sub.p256dh,
    auth: sub.auth,
    created_at: new Date().toISOString(),
  });
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  await admin().from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export interface PushTarget {
  userId: string;
  subs: { endpoint: string; p256dh: string; auth: string }[];
  title: string;
  body: string;
  url: string;
  icon: string;
}

/** Who should get today's reminder + what it should say. A user is a target if
 * they have a push subscription, weren't already pinged today, haven't voted
 * today, and still have an open scored question to answer. Streak-holders get a
 * "save your streak" message; everyone else a "new questions" nudge. */
export async function dailyReminderTargets(): Promise<PushTarget[]> {
  const db = await getDb();
  const today = jlmDateKey(new Date());

  const subsByUser = new Map<string, PushTarget["subs"]>();
  for (const s of db.push_subscriptions) {
    const arr = subsByUser.get(s.user_id) ?? [];
    arr.push({ endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth });
    subsByUser.set(s.user_id, arr);
  }

  const targets: PushTarget[] = [];
  for (const [userId, subs] of subsByUser) {
    const u = db.users.find((x) => x.id === userId);
    if (!u || u.banned) continue;
    if (u.last_push_on === today) continue; // already reminded today
    const votedToday = db.votes.some((v) => v.user_id === userId && jlmDateKey(new Date(v.voted_at)) === today);
    if (votedToday) continue; // already active today — no nudge needed

    const myLeagues = db.league_members.filter((m) => m.user_id === userId).map((m) => m.league_id);
    let unanswered = 0;
    let leagueName = "";
    // The single hottest open question to put IN the push — a concrete question
    // pulls a tap far better than "you have questions". We take the first
    // unanswered scored one (getOpenQuestionsForLeague is soonest-closing first)
    // and how many league-mates already guessed it (social proof).
    let hot: { text: string; leagueId: string; voters: number } | null = null;
    for (const lid of myLeagues) {
      const qs = await getOpenQuestionsForLeague(lid);
      for (const q of qs) {
        if (q.is_market || q.resolution === "consensus") continue;
        const voted = db.votes.some((v) => v.user_id === userId && v.question_id === q.id && v.league_id === lid);
        if (!voted) {
          unanswered++;
          if (!leagueName) leagueName = db.leagues.find((l) => l.id === lid)?.name ?? "";
          if (!hot) {
            const voters = db.votes.filter((v) => v.question_id === q.id && v.league_id === lid).length;
            hot = { text: q.text_he, leagueId: lid, voters };
          }
        }
      }
    }
    if (unanswered === 0) continue; // nothing to come back for today

    const streak = effectiveStreak(u); // the live streak, so we don't nag "don't lose it" after it's already broken
    const title = streak > 0 ? "🔥 אל תאבדו את הרצף!" : "🎯 שאלה מחכה לתשובה שלך";
    // Body = the actual question + how many friends already answered it.
    const friends = hot && hot.voters > 0
      ? ` · כבר ${hot.voters === 1 ? "חבר ניחש" : `${hot.voters} חברים ניחשו`}`
      : "";
    const body = hot ? `${hot.text}${friends}` : `${unanswered} שאלות חדשות מחכות לך — דקה ביום 🎯`;
    const url = hot ? `/today?league=${hot.leagueId}` : "/today"; // deep-link straight to that league
    targets.push({ userId, subs, title, body, url, icon: streak > 0 ? "/mascot/fire.png" : "/mascot/point.png" });
  }
  return targets;
}

/** Mark these users as reminded today (cron dedup). */
export async function markPushed(userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  await admin().from("users").update({ last_push_on: jlmDateKey(new Date()) }).in("id", userIds);
}

// --- Comments on שוק התחזיות bets ------------------------------------------

export interface QuestionCommentView {
  id: string;
  body: string;
  authorName: string;
  authorColor: string;
  authorIcon?: string;
  authorLevel: number;
  isMine: boolean;
  createdAt: string;
  // The author's market position in THIS bet (their biggest-held outcome), so a
  // comment is read with the skin-in-the-game it carries. Undefined = no position.
  position?: { optionText: string; shares: number; coins: number };
}

/** Comments on a market question (bet), newest first. Hidden ones are dropped.
 * Each comment is annotated with the author's current position in this bet. */
export async function questionComments(questionId: string, userId: string): Promise<QuestionCommentView[]> {
  const db = await getDb();
  const users = new Map(db.users.map((u) => [u.id, u]));
  const q = db.questions.find((x) => x.id === questionId);
  const optText = new Map((q?.options ?? []).map((o) => [o.id, o.text_he]));

  // Per-user net shares per outcome + net coins invested (cost + fee) in this bet.
  const byUser = new Map<string, { shares: Record<string, number>; invested: number }>();
  for (const t of db.market_trades) {
    if (t.question_id !== questionId || !t.user_id) continue;
    const e = byUser.get(t.user_id) ?? { shares: {}, invested: 0 };
    e.shares[t.option_id] = (e.shares[t.option_id] ?? 0) + t.shares;
    e.invested += t.cost + t.fee;
    byUser.set(t.user_id, e);
  }
  const positionFor = (uid: string | null): QuestionCommentView["position"] => {
    if (!uid) return undefined;
    const e = byUser.get(uid);
    if (!e) return undefined;
    let bestOpt = "";
    let bestShares = 0;
    for (const [oid, sh] of Object.entries(e.shares)) if (sh > bestShares) { bestShares = sh; bestOpt = oid; }
    if (bestShares <= 0) return undefined; // sold out / net short → no displayed position
    return { optionText: optText.get(bestOpt) ?? "", shares: Math.round(bestShares), coins: Math.max(0, Math.round(e.invested)) };
  };

  return db.question_comments
    .filter((c) => c.question_id === questionId && !c.hidden)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((c) => {
      const u = c.user_id ? users.get(c.user_id) : undefined;
      return {
        id: c.id,
        body: c.body,
        authorName: u?.display_name ?? "משתתף",
        authorColor: u?.avatar_color ?? "#6C5CE7",
        authorIcon: u?.avatar_icon,
        authorLevel: u ? levelForXp(computeUserXp(db, u.id).xp) : 1,
        isMine: !!userId && c.user_id === userId,
        createdAt: c.created_at,
        position: positionFor(c.user_id),
      };
    });
}

/** Post a comment on a market bet. Any signed-in, non-banned user; screened for
 * profanity (returns the screen reason so the UI can explain a block). */
export async function createQuestionComment(userId: string, questionId: string, body: string): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const me = db.users.find((u) => u.id === userId);
  if (!me || me.banned) return { ok: false, error: "forbidden" };
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || !q.is_market) return { ok: false, error: "forbidden" }; // comments live only on bets
  const screen = screenText(body, { maxLen: 280 });
  if (!screen.ok) return { ok: false, error: screen.reason };
  const { error } = await admin().from("question_comments").insert({
    id: genId(), question_id: questionId, user_id: userId, body: body.trim().slice(0, 280),
    hidden: false, created_at: new Date().toISOString(),
  });
  return { ok: !error, error: error ? "db" : undefined };
}

/** Soft-hide a comment (reversible). Allowed for the comment's author or an
 * admin. Used to remove an inappropriate / test comment from the thread. */
export async function hideQuestionComment(userId: string, commentId: string): Promise<{ ok: boolean }> {
  const db = await getDb();
  const me = db.users.find((u) => u.id === userId);
  const c = db.question_comments.find((x) => x.id === commentId);
  if (!me || !c) return { ok: false };
  if (c.user_id !== userId && !isAdminEmail(me.email)) return { ok: false }; // author or admin only
  const { error } = await admin().from("question_comments").update({ hidden: true }).eq("id", commentId);
  return { ok: !error };
}

export interface PendingResult { question: Question; pickText: string }

/** Questions the user voted on in this league that have closed but aren't
 * resolved yet — shown on /today as "ממתינות לתוצאה" (awaiting result). */
export async function pendingResultsForUser(userId: string, leagueId: string): Promise<PendingResult[]> {
  const db = await getDb();
  const now = Date.now();
  const out: PendingResult[] = [];
  for (const v of db.votes) {
    if (v.user_id !== userId || v.league_id !== leagueId) continue;
    const q = db.questions.find((x) => x.id === v.question_id);
    if (!q || q.status === "resolved" || q.status === "cancelled") continue;
    if (q.resolution === "consensus") continue; // Evergreen — auto-settles at close, not "awaiting"
    if (q.status !== "closed" && Date.parse(q.closes_at) > now) continue; // still open
    out.push({ question: q, pickText: q.options.find((o) => o.id === v.option_id)?.text_he ?? "" });
  }
  return out.sort((a, b) => Date.parse(b.question.closes_at) - Date.parse(a.question.closes_at));
}

export async function getUserVote(userId: string, questionId: string, leagueId: string): Promise<Vote | undefined> {
  return (await getDb()).votes.find(
    (v) => v.user_id === userId && v.question_id === questionId && v.league_id === leagueId,
  );
}

/** Did the user answer this question in ANY league? Used by the league-independent
 * opinion polls so a poll answered once shows as answered everywhere. */
export async function getUserVoteAny(userId: string, questionId: string): Promise<Vote | undefined> {
  return (await getDb()).votes.find((v) => v.user_id === userId && v.question_id === questionId);
}

/**
 * Cast a vote. Ignored if already voted (locked-in) or the question isn't open.
 * On a successful vote, also runs the daily-streak update and returns any
 * streak event so the UI can celebrate.
 */
export async function castVote(
  userId: string,
  questionId: string,
  leagueId: string,
  optionId: string,
): Promise<{ ok: boolean; streak: StreakEvent | null; reason?: "dup" | "closed" }> {
  const db = await getDb();
  const me = db.users.find((u) => u.id === userId);
  if (!me || me.banned) return { ok: false, streak: null }; // banned users can't act
  // An existing vote is no longer a hard stop — players may CHANGE their mind
  // while the question is still open (applied after the validity checks below).
  const existing = db.votes.find((v) => v.user_id === userId && v.question_id === questionId && v.league_id === leagueId);
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || q.status !== "open") return { ok: false, streak: null, reason: "closed" };
  if (Date.parse(q.closes_at) <= Date.now()) return { ok: false, streak: null, reason: "closed" }; // past the deadline
  if (q.is_market) return { ok: false, streak: null }; // market questions live only in the שוק tab
  if (!q.options.some((o) => o.id === optionId)) return { ok: false, streak: null };
  if (!db.league_members.some((m) => m.league_id === leagueId && m.user_id === userId)) {
    return { ok: false, streak: null };
  }
  // The question must be one this league is actually served: in its own
  // categories, or an evergreen "backup" category used as the dry-league fallback
  // (see getOpenQuestionsForLeague). Otherwise a hand-POSTed vote could score on
  // an out-of-scope question and corrupt the leaderboard.
  const leagueCatIds = new Set(
    db.league_categories.filter((lc) => lc.league_id === leagueId).map((lc) => lc.category_id),
  );
  const qCat = db.categories.find((c) => c.id === q.category_id);
  const isBackupCat = qCat?.activity === "backup" || qCat?.slug === HOT_QUESTIONS_SLUG;
  if (q.resolution === "consensus") {
    // Opinion polls: a global poll (no league_id) is votable from any league the
    // user belongs to; a league-scoped poll must be voted within its OWN league,
    // so an outsider can't hand-POST a vote and skew another league's poll.
    if (q.league_id && q.league_id !== leagueId) return { ok: false, streak: null };
  } else if (!leagueCatIds.has(q.category_id) && !isBackupCat) {
    // Scored (external) questions stay bound to the league's categories.
    return { ok: false, streak: null };
  }

  // CHANGE of mind — the question is still open, so update the existing pick
  // instead of inserting. Update every copy of this user's vote on the question
  // (all leagues stay in sync) and do NOT re-tick the streak or re-mint coins —
  // those fire only on the first answer, so editing your guess can't farm them.
  if (existing) {
    if (existing.option_id === optionId) return { ok: true, streak: null }; // same pick → no-op
    const upd = await admin().from("votes")
      .update({ option_id: optionId, is_correct: null, points_awarded: 0, voted_at: new Date().toISOString() })
      .eq("user_id", userId).eq("question_id", questionId);
    return { ok: !upd.error, streak: null };
  }

  const sb = admin();
  const ins = await sb.from("votes").insert({
    id: genId(),
    user_id: userId,
    question_id: questionId,
    option_id: optionId,
    league_id: leagueId,
    is_correct: null,
    points_awarded: 0,
    voted_at: new Date().toISOString(),
  });
  if (ins.error) return { ok: false, streak: null };

  // Opinion ("consensus") polls are just-for-fun: the vote is recorded (for the
  // crowd tally + XP), but it does NOT tick the daily streak or mint streak-coins
  // — only real, scored predictions do, so a streak reflects actual guessing.
  const user = db.users.find((u) => u.id === userId);
  const streak = user && q.resolution !== "consensus" ? applyStreakOnVote(user) : null; // mutates the in-memory user
  if (user && q.resolution !== "consensus") {
    await sb.from("users").update({
      current_streak: user.current_streak,
      longest_streak: user.longest_streak,
      last_vote_date: user.last_vote_date,
      streak_freezes_available: user.streak_freezes_available,
      last_freeze_grant_date: user.last_freeze_grant_date,
    }).eq("id", userId);
    // Market beta: a daily streak tick also earns coins — applied atomically so a
    // concurrent bet/payout can't clobber it. Streak/score logic is untouched.
    if (streak) await adjustCoins(userId, STREAK_COIN_REWARD);
  }

  // Propagate the same answer to the user's OTHER leagues that show this same
  // question (its category is in the league, or it's a backup question), so they
  // don't have to answer it again per league — and it counts in each. Direct
  // inserts (not a recursive castVote) so streak / coins fire only once; the
  // per-league unique constraint dedupes safely.
  const myLeagueIds = db.league_members.filter((m) => m.user_id === userId).map((m) => m.league_id);
  const votedLeagues = new Set(
    db.votes.filter((v) => v.user_id === userId && v.question_id === questionId).map((v) => v.league_id),
  );
  votedLeagues.add(leagueId);
  for (const lid of myLeagueIds) {
    if (votedLeagues.has(lid)) continue;
    const lcats = new Set(db.league_categories.filter((x) => x.league_id === lid).map((x) => x.category_id));
    if (!lcats.has(q.category_id)) continue; // only leagues that natively show it — avoids phantom backup-fallback votes
    await sb.from("votes").insert({
      id: genId(), user_id: userId, question_id: questionId, option_id: optionId,
      league_id: lid, is_correct: null, points_awarded: 0, voted_at: new Date().toISOString(),
    });
  }
  return { ok: true, streak };
}

// --- Admin: create / resolve ----------------------------------------------
export async function adminCreateQuestion(input: {
  text_he: string;
  category_id: number;
  options: { id: string; text_he: string }[];
  opens_at: string;
  closes_at: string;
  resolves_at: string | null;
  is_market?: boolean;
  resolution?: "external" | "consensus";
  resolve_rules?: string | null;
  resolution_meta?: ResolutionMeta | null;
}): Promise<Question> {
  const now = Date.now();
  // Created as 'draft'; the cron (tickStatuses) opens it when opens_at passes.
  const status: Question["status"] = Date.parse(input.opens_at) <= now ? "open" : "draft";
  const q: Question = {
    id: genId(),
    text_he: input.text_he.trim(),
    category_id: input.category_id,
    options: input.options,
    opens_at: input.opens_at,
    closes_at: input.closes_at,
    resolves_at: input.resolves_at,
    correct_option_id: null,
    status,
    created_at: new Date().toISOString(),
    is_market: !!input.is_market,
    resolution: input.resolution ?? "external",
    resolve_rules: input.resolve_rules?.trim() || null,
    resolution_meta: input.resolution_meta ?? null,
  };
  let { error } = await admin().from("questions").insert(q);
  if (error) {
    // Migration 0025 (resolution_meta) not run yet — drop it and retry.
    const { resolution_meta: _m, ...r1 } = q;
    ({ error } = await admin().from("questions").insert(r1));
  }
  if (error) {
    // Migration 0020 (resolve_rules) also missing — drop both and retry.
    const { resolution_meta: _m, resolve_rules: _rr, ...r2 } = q;
    ({ error } = await admin().from("questions").insert(r2));
  }
  return q;
}

// --- Daily auto-generation bot ---------------------------------------------

export interface GenContextCat {
  id: number; name_he: string; slug: string;
  openCount: number;      // open, future-closing questions already in this category
  recent: string[];       // recent question texts (so the bot doesn't repeat itself)
}

/** Context the daily generator needs: active categories with how many open
 * questions each already has (to skip saturated ones — token saving) and recent
 * texts for dedup avoidance. */
export async function genContext(): Promise<GenContextCat[]> {
  await tickStatuses();
  const db = await getDb();
  const now = Date.now();
  return db.categories
    .filter((c) => c.active !== false)
    .map((c) => {
      const inCat = db.questions.filter((q) => q.category_id === c.id);
      const openCount = inCat.filter((q) => q.status === "open" && Date.parse(q.closes_at) > now).length;
      const recent = [...inCat]
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(0, 15)
        .map((q) => q.text_he);
      return { id: c.id, name_he: c.name_he, slug: c.slug, openCount, recent };
    });
}

/** One row per generation attempt (published or dropped) — see migration 0026.
 * Best-effort: silently no-ops if the table isn't there yet. */
export async function recordGenLog(e: {
  categoryId: number; topic: string; status: "published" | "dropped";
  dropReason?: string | null; estProbability?: number | null; questionId?: string | null;
}): Promise<void> {
  await admin().from("question_gen_log").insert({
    id: genId(), category_id: e.categoryId, topic: e.topic, status: e.status,
    drop_reason: e.dropReason ?? null, est_probability: e.estProbability ?? null,
    question_id: e.questionId ?? null, created_at: new Date().toISOString(),
  });
}

export interface GenLogRow {
  category_id: number | null; topic: string | null; status: string;
  drop_reason: string | null; est_probability: number | null;
  question_id: string | null; created_at: string;
}

/** The last 24h of generation-bot activity, for the admin transparency panel. */
export async function todaysGenLog(): Promise<GenLogRow[]> {
  const sinceIso = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { data } = await admin()
    .from("question_gen_log").select("*")
    .gte("created_at", sinceIso).order("created_at", { ascending: false });
  return (data ?? []) as GenLogRow[];
}

/** Auto-resolve Evergreen "consensus" questions whose close time has passed: the
 * winning option is the one MOST voters picked (global plurality). No external
 * truth needed — fully hands-off. Idempotent (resolveQuestion atomically claims
 * each, so a re-run or concurrent call never double-scores). */
export async function resolveDueConsensusQuestions(): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const due = db.questions.filter(
    (q) =>
      q.resolution === "consensus" &&
      !q.is_market &&
      q.status !== "resolved" &&
      q.status !== "cancelled" &&
      Date.parse(q.closes_at) <= now,
  );
  for (const q of due) {
    const tally = new Map<string, number>();
    const counted = new Set<string>();
    for (const v of db.votes) {
      if (v.question_id !== q.id || counted.has(v.user_id)) continue; // one vote per user (cross-league dedupe)
      counted.add(v.user_id);
      tally.set(v.option_id, (tally.get(v.option_id) ?? 0) + 1);
    }
    if (tally.size === 0) { await cancelQuestion(q.id); continue; } // no votes — void it, don't leave it dangling
    let best = "";
    let bestN = -1;
    let tie = false;
    for (const o of q.options) {
      const n = tally.get(o.id) ?? 0;
      if (n > bestN) { bestN = n; best = o.id; tie = false; }
      else if (n === bestN && bestN > 0) { tie = true; }
    }
    // A two-way (plurality) tie is voided rather than handed to whichever option
    // was listed first — fairer for a self-resolving question. Nobody is scored.
    if (bestN <= 0 || tie) { await cancelQuestion(q.id); continue; }
    await resolveQuestion(q.id, best);
  }
}

/**
 * Resolve a question: set the correct option and score every vote on it across
 * all leagues. +10 for correct, 0 otherwise. This is the whole scoring engine.
 */
export async function resolveQuestion(questionId: string, correctOptionId: string): Promise<boolean> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q) return false;
  if (q.status === "resolved" || q.status === "cancelled") return false;
  // The winning option must be a real option, else every vote scores wrong.
  if (!q.options.some((o) => o.id === correctOptionId)) return false;
  const sb = admin();

  // Atomic claim: only the first caller flips draft/open/closed → resolved; a
  // concurrent second call updates 0 rows and bails (never double-scores).
  const claim = await sb.from("questions")
    .update({ correct_option_id: correctOptionId, status: "resolved", resolves_at: new Date().toISOString() })
    .eq("id", questionId).neq("status", "resolved").neq("status", "cancelled")
    .select("id");
  if (!claim.data || claim.data.length === 0) return false;

  // Opinion ("consensus") questions are just-for-fun: we record the crowd's pick
  // above (correct_option_id) so the UI can show what most people chose, but we
  // DON'T score them — votes keep is_correct = null and 0 points, so they never
  // touch the leaderboard, accuracy, or streak record. Only externally-resolved
  // (real-event) questions count for points.
  if (q.resolution === "consensus") return true;

  // Snapshot each member's pre-resolution rank so the leaderboard can show the
  // movement this result causes (▲/▼ and "you overtook X"). Computed from the
  // current (pre-scoring) snapshot.
  const affectedLeagues = new Set(
    db.votes.filter((v) => v.question_id === questionId).map((v) => v.league_id),
  );
  for (const lid of affectedLeagues) {
    const rows = await leaderboard(lid);
    for (const row of rows) {
      await sb.from("league_members").update({ prev_rank: row.rank })
        .eq("league_id", lid).eq("user_id", row.user.id);
    }
  }

  // Score the votes in two set-based updates (winners then everyone else).
  await sb.from("votes").update({ is_correct: true, points_awarded: POINTS_CORRECT })
    .eq("question_id", questionId).eq("option_id", correctOptionId);
  await sb.from("votes").update({ is_correct: false, points_awarded: 0 })
    .eq("question_id", questionId).neq("option_id", correctOptionId);
  return true;
}

// Auto-resolver backoff (minutes): each RETRY_LATER advances one step, pushing
// the next re-check further out so a slow-to-confirm event isn't polled every
// 30 min. After the final step the question auto-escalates to a human instead of
// looping forever — this is the resolver's main web-search cost lever.
const RESOLVE_BACKOFF_MIN = [30, 90, 240, 720, 1440];

/** The agent decided the event isn't settle-able yet (RETRY_LATER). Instead of
 * leaving it due (re-checked every cron run ≈ a paid web search each time), push
 * its next check out on the growing backoff schedule; once exhausted, hand it to
 * a human. Reuses the same `resolves_at <= now` gate the pending list uses. */
export async function retryLaterQuestion(questionId: string): Promise<{
  ok: boolean; escalated?: boolean; nextAt?: string; attempts?: number;
}> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || q.status === "resolved" || q.status === "cancelled") return { ok: false };
  const attempts = q.resolve_attempts ?? 0;

  // Exhausted the backoff schedule → stop polling, ask a human (re-uses the
  // escalation flag + graceful fallback in updateQuestion).
  if (attempts >= RESOLVE_BACKOFF_MIN.length) {
    const updated = await updateQuestion(questionId, { needs_human_resolution: true });
    return { ok: updated, escalated: updated, attempts };
  }

  const mins = RESOLVE_BACKOFF_MIN[attempts];
  const nextAt = new Date(Date.now() + mins * 60_000).toISOString();
  const sb = admin();
  let { error } = await sb.from("questions")
    .update({ resolves_at: nextAt, resolve_attempts: attempts + 1 })
    .eq("id", questionId).neq("status", "resolved").neq("status", "cancelled");
  if (error) {
    // Migration 0024 not run yet (no resolve_attempts column) — still back off by
    // bumping only resolves_at, just without the counter / auto-escalation.
    ({ error } = await sb.from("questions")
      .update({ resolves_at: nextAt })
      .eq("id", questionId).neq("status", "resolved").neq("status", "cancelled"));
  }
  return { ok: !error, nextAt, attempts: attempts + 1 };
}

/** Best-effort: store the agent's evidence/sources on a question after it's been
 * settled (audit + shown to players). Silently no-ops if migration 0024's column
 * isn't present yet, so it can never break the resolution itself. */
export async function setResolutionEvidence(questionId: string, evidence: string): Promise<void> {
  const text = evidence.trim();
  if (!text) return;
  await admin().from("questions").update({ resolution_evidence: text.slice(0, 2000) }).eq("id", questionId);
}

export async function addCategory(slug: string, nameHe: string, color?: string): Promise<void> {
  // id is a serial — let Postgres assign it. Single object (not a ternary union)
  // so the typed insert doesn't flag `color` as an excess property.
  const payload: { slug: string; name_he: string; active: boolean; color?: string } = {
    slug: slug.trim(),
    name_he: nameHe.trim(),
    active: true,
  };
  if (color) payload.color = color;
  const { error } = await admin().from("categories").insert(payload);
  // If the `color` column doesn't exist yet (migration 0003 not run), retry
  // without it so category creation still works.
  if (error && color) {
    await admin().from("categories").insert({ slug: payload.slug, name_he: payload.name_he, active: true });
  }
}

// --- XP & levels -----------------------------------------------------------
// XP is *derived* from recorded activity (never a stored balance), so it can
// only ever grow and is always consistent — no migration, and every existing
// player is retroactively credited for past play. Coins (צ׳קלים) are untouched:
// they stay the win/lose skill currency; XP is the permanent progress track.
// The weights live in lib/xp.ts (XP_REWARDS) so the explainer can't drift.

export interface XpBreakdown {
  answered: number; // distinct questions answered
  correct: number; // distinct questions answered correctly
  activeDays: number; // distinct days played
  leaguesCreated: number;
  friendsInvited: number; // distinct others who joined a league you created
  trades: number;
}

/** Total XP for a user from a loaded snapshot (no I/O). Counts DISTINCT
 * questions, not vote rows, so the cross-league answer propagation in castVote
 * can't inflate XP by however many leagues you're in. */
// XP is a pure function of the snapshot, but it's recomputed a lot per request:
// once per member in both leaderboards, once in playerCardStats for every row,
// once per comment author… each call scans all votes/leagues/members/trades.
// Memoize per (snapshot, user): the WeakMap is keyed by the db object, which
// React's cache() keeps stable within a request and lets the GC drop once the
// request's snapshot is gone — so it's request-scoped with zero staleness.
const xpMemo = new WeakMap<Database, Map<string, { xp: number; breakdown: XpBreakdown }>>();

function computeUserXp(db: Database, userId: string): { xp: number; breakdown: XpBreakdown } {
  let perSnapshot = xpMemo.get(db);
  if (!perSnapshot) {
    perSnapshot = new Map();
    xpMemo.set(db, perSnapshot);
  }
  const cached = perSnapshot.get(userId);
  if (cached) return cached;
  const result = computeUserXpRaw(db, userId);
  perSnapshot.set(userId, result);
  return result;
}

function computeUserXpRaw(db: Database, userId: string): { xp: number; breakdown: XpBreakdown } {
  const myVotes = db.votes.filter((v) => v.user_id === userId);
  const answered = new Set(myVotes.map((v) => v.question_id));
  const correct = new Set(myVotes.filter((v) => v.is_correct === true).map((v) => v.question_id));
  const activeDays = new Set(myVotes.map((v) => jlmDateKey(new Date(v.voted_at))));
  const myLeagueIds = new Set(db.leagues.filter((l) => l.creator_id === userId).map((l) => l.id));
  const friendsInvited = new Set(
    db.league_members.filter((m) => myLeagueIds.has(m.league_id) && m.user_id !== userId).map((m) => m.user_id),
  );
  const trades = db.market_trades.filter((t) => t.user_id === userId).length;

  const breakdown: XpBreakdown = {
    answered: answered.size,
    correct: correct.size,
    activeDays: activeDays.size,
    leaguesCreated: myLeagueIds.size,
    friendsInvited: friendsInvited.size,
    trades,
  };
  const xp =
    breakdown.answered * XP_REWARDS.answer +
    breakdown.correct * XP_REWARDS.correct +
    breakdown.activeDays * XP_REWARDS.activeDay +
    breakdown.leaguesCreated * XP_REWARDS.leagueCreated +
    breakdown.friendsInvited * XP_REWARDS.friendInvited +
    breakdown.trades * XP_REWARDS.trade;
  return { xp, breakdown };
}

export interface UserXp extends LevelInfo {
  breakdown: XpBreakdown;
}

/** A user's XP total + level + per-source breakdown (for the profile card). */
export async function userXp(userId: string): Promise<UserXp> {
  const { xp, breakdown } = computeUserXp(await getDb(), userId);
  return { ...levelInfo(xp), breakdown };
}

// --- Leaderboard & stats ---------------------------------------------------
export interface LeaderRow {
  user: User;
  points: number;
  correct: number;
  total: number; // resolved votes
  accuracy: number; // 0-100
  level: number; // XP level (status chip next to the name)
  rank: number;
  prevRank: number | null; // rank before the last resolution (for ▲/▼)
}

export async function leaderboard(leagueId: string): Promise<LeaderRow[]> {
  const db = await getDb();
  const memberIds = db.league_members.filter((m) => m.league_id === leagueId).map((m) => m.user_id);
  const members = db.users.filter((u) => memberIds.includes(u.id) && !u.banned); // banned users drop off the board
  const rows = members.map((user) => {
    const votes = db.votes.filter((v) => v.league_id === leagueId && v.user_id === user.id);
    const resolved = votes.filter((v) => v.is_correct !== null);
    const correct = resolved.filter((v) => v.is_correct).length;
    const points = votes.reduce((s, v) => s + v.points_awarded, 0);
    const total = resolved.length;
    const member = db.league_members.find((m) => m.league_id === leagueId && m.user_id === user.id);
    return {
      user,
      points,
      correct,
      total,
      accuracy: total ? Math.round((correct / total) * 100) : 0,
      level: levelForXp(computeUserXp(db, user.id).xp),
      rank: 0,
      prevRank: member?.prev_rank ?? null,
    };
  });
  rows.sort((a, b) => b.points - a.points || b.accuracy - a.accuracy || a.user.display_name.localeCompare(b.user.display_name, "he"));
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

/** Leaderboard for the current Israeli week only — points from questions that
 * resolved since Sunday 00:00. Drives "טבלת השבוע". */
export async function weeklyLeaderboard(leagueId: string): Promise<LeaderRow[]> {
  const db = await getDb();
  const start = Date.parse(jlmWeekStartIso());
  const resolvedAt = new Map<string, number>();
  for (const q of db.questions) {
    if (q.status === "resolved" && q.resolves_at) resolvedAt.set(q.id, Date.parse(q.resolves_at));
  }
  const memberIds = db.league_members.filter((m) => m.league_id === leagueId).map((m) => m.user_id);
  const members = db.users.filter((u) => memberIds.includes(u.id) && !u.banned); // banned users drop off the board
  const rows = members.map((user) => {
    const weekly = db.votes.filter((v) => {
      if (v.league_id !== leagueId || v.user_id !== user.id || v.is_correct === null) return false;
      const t = resolvedAt.get(v.question_id);
      return t !== undefined && t >= start;
    });
    const correct = weekly.filter((v) => v.is_correct).length;
    const total = weekly.length;
    return {
      user,
      points: weekly.reduce((s, v) => s + v.points_awarded, 0),
      correct,
      total,
      accuracy: total ? Math.round((correct / total) * 100) : 0,
      level: levelForXp(computeUserXp(db, user.id).xp),
      rank: 0,
      prevRank: null as number | null, // weekly has no movement snapshot
    };
  });
  rows.sort((a, b) => b.points - a.points || b.accuracy - a.accuracy || a.user.display_name.localeCompare(b.user.display_name, "he"));
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

export async function userRank(leagueId: string, userId: string): Promise<{ rank: number; of: number }> {
  const rows = await leaderboard(leagueId);
  const idx = rows.findIndex((r) => r.user.id === userId);
  return { rank: idx >= 0 ? idx + 1 : rows.length, of: rows.length };
}

/** For the share card: how many in the league got this question right. */
export async function questionStats(questionId: string, leagueId: string): Promise<{ correct: number; total: number }> {
  const votes = (await getDb()).votes.filter((v) => v.question_id === questionId && v.league_id === leagueId);
  const resolved = votes.filter((v) => v.is_correct !== null);
  return { correct: resolved.filter((v) => v.is_correct).length, total: resolved.length };
}

// --- Results banner --------------------------------------------------------
export interface ResultItem {
  vote: Vote;
  question: Question;
  isCorrect: boolean;
}

/** Resolved results in this league since the user last saw their results. */
export async function newResultsForUser(userId: string, leagueId: string): Promise<ResultItem[]> {
  const db = await getDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return [];
  const since = Date.parse(user.last_results_seen_at);
  const items: ResultItem[] = [];
  for (const v of db.votes) {
    if (v.user_id !== userId || v.league_id !== leagueId || v.is_correct === null) continue;
    const q = db.questions.find((x) => x.id === v.question_id);
    if (!q || q.status !== "resolved" || !q.resolves_at) continue;
    if (Date.parse(q.resolves_at) <= since) continue;
    items.push({ vote: v, question: q, isCorrect: !!v.is_correct });
  }
  return items.sort((a, b) => Date.parse(b.question.resolves_at!) - Date.parse(a.question.resolves_at!));
}

export async function markResultsSeen(userId: string): Promise<void> {
  await admin().from("users").update({ last_results_seen_at: new Date().toISOString() }).eq("id", userId);
}

// --- Profile ---------------------------------------------------------------
export interface ProfileStats {
  totalPoints: number;
  accuracy: number;
  resolvedCount: number;
  recent: { vote: Vote; question: Question; status: "correct" | "wrong" | "pending" }[];
}

export async function profileStats(userId: string): Promise<ProfileStats> {
  const db = await getDb();
  const votes = db.votes.filter((v) => v.user_id === userId);
  const resolved = votes.filter((v) => v.is_correct !== null);
  const correct = resolved.filter((v) => v.is_correct).length;
  const recent = [...votes]
    .sort((a, b) => Date.parse(b.voted_at) - Date.parse(a.voted_at))
    .slice(0, 10)
    .map((v) => {
      const question = db.questions.find((q) => q.id === v.question_id)!;
      const status = v.is_correct === null ? "pending" : v.is_correct ? "correct" : "wrong";
      return { vote: v, question, status: status as "correct" | "wrong" | "pending" };
    })
    .filter((r) => r.question);
  return {
    totalPoints: votes.reduce((s, v) => s + v.points_awarded, 0),
    accuracy: resolved.length ? Math.round((correct / resolved.length) * 100) : 0,
    resolvedCount: resolved.length,
    recent,
  };
}

// --- Public player card (tap a player in a league) -------------------------
export interface PlayerCardStats {
  id: string;
  name: string;
  color: string;
  icon?: string;
  totalPoints: number;
  accuracy: number;
  resolvedCount: number;
  correctCount: number;
  currentStreak: number;
  longestStreak: number;
  leaguesCount: number;
  xp: number;
  level: number;
  levelTitle: string;
  levelEmoji: string;
}

/** Basic, non-private success stats for any player (shown on tap). */
export async function playerCardStats(userId: string): Promise<PlayerCardStats | null> {
  const db = await getDb();
  const u = db.users.find((x) => x.id === userId);
  if (!u) return null;
  const votes = db.votes.filter((v) => v.user_id === userId);
  const resolved = votes.filter((v) => v.is_correct !== null);
  const correct = resolved.filter((v) => v.is_correct).length;
  const leaguesCount = new Set(
    db.league_members.filter((m) => m.user_id === userId).map((m) => m.league_id),
  ).size;
  const xp = levelInfo(computeUserXp(db, userId).xp);
  return {
    id: u.id,
    name: u.display_name,
    color: u.avatar_color,
    icon: u.avatar_icon,
    totalPoints: votes.reduce((s, v) => s + v.points_awarded, 0),
    accuracy: resolved.length ? Math.round((correct / resolved.length) * 100) : 0,
    resolvedCount: resolved.length,
    correctCount: correct,
    currentStreak: effectiveStreak(u),
    longestStreak: u.longest_streak,
    leaguesCount,
    xp: xp.xp,
    level: xp.level,
    levelTitle: xp.title,
    levelEmoji: xp.emoji,
  };
}

// --- Profile dashboard (per-user analytics) --------------------------------
export interface ProfileLeagueRow {
  id: string;
  name: string;
  isPublic: boolean;
  rank: number;
  of: number;
  points: number;
  accuracy: number;
  members: number;
}

export interface ProfileDashboard {
  totalPoints: number;
  accuracy: number;
  resolvedCount: number;
  pendingCount: number;
  correctCount: number;
  wrongCount: number;
  currentStreak: number;
  longestStreak: number;
  leaguesCount: number;
  bestLeague: ProfileLeagueRow | null;
  leagues: ProfileLeagueRow[];
  categories: { name: string; accuracy: number; total: number; correct: number }[];
  recent: { vote: Vote; question: Question; status: "correct" | "wrong" | "pending" | "poll"; leagueName: string }[];
}

export async function profileDashboard(userId: string): Promise<ProfileDashboard> {
  const db = await getDb();
  const user = db.users.find((u) => u.id === userId);
  const votes = db.votes.filter((v) => v.user_id === userId);
  const resolved = votes.filter((v) => v.is_correct !== null);
  const correct = resolved.filter((v) => v.is_correct).length;

  // Per-league standing (reuses the leaderboard so ranks/accuracy match exactly).
  const cats = new Map(db.categories.map((c) => [c.id, c]));
  const myLeagueIds = new Set(db.league_members.filter((m) => m.user_id === userId).map((m) => m.league_id));
  const myLeagues = db.leagues.filter((l) => myLeagueIds.has(l.id));
  const leagueRows = await Promise.all(myLeagues.map(async (l) => {
    const rows = await leaderboard(l.id);
    const mine = rows.find((r) => r.user.id === userId);
    return {
      id: l.id,
      name: l.name,
      isPublic: !!l.is_public,
      rank: mine?.rank ?? rows.length,
      of: rows.length,
      points: mine?.points ?? 0,
      accuracy: mine?.accuracy ?? 0,
      members: rows.length,
    };
  }));
  const leagues = leagueRows.sort((a, b) => a.rank - b.rank || b.points - a.points);

  // Accuracy by category (across all leagues), resolved votes only.
  const byCat = new Map<number, { correct: number; total: number }>();
  for (const v of resolved) {
    const q = db.questions.find((x) => x.id === v.question_id);
    if (!q) continue;
    const c = byCat.get(q.category_id) ?? { correct: 0, total: 0 };
    c.total += 1;
    if (v.is_correct) c.correct += 1;
    byCat.set(q.category_id, c);
  }
  const categories = [...byCat.entries()]
    .map(([cid, s]) => ({
      name: cats.get(cid)?.name_he ?? "",
      accuracy: s.total ? Math.round((s.correct / s.total) * 100) : 0,
      total: s.total,
      correct: s.correct,
    }))
    .sort((a, b) => b.total - a.total);

  const recent = [...votes]
    .sort((a, b) => Date.parse(b.voted_at) - Date.parse(a.voted_at))
    .slice(0, 12)
    .map((v) => {
      const question = db.questions.find((q) => q.id === v.question_id)!;
      // Opinion (consensus) polls show as a neutral "💬" — they're never scored.
      const status = question?.resolution === "consensus"
        ? "poll"
        : v.is_correct === null ? "pending" : v.is_correct ? "correct" : "wrong";
      return {
        vote: v,
        question,
        status: status as "correct" | "wrong" | "pending" | "poll",
        leagueName: db.leagues.find((l) => l.id === v.league_id)?.name ?? "",
      };
    })
    .filter((r) => r.question);

  return {
    totalPoints: votes.reduce((s, v) => s + v.points_awarded, 0),
    accuracy: resolved.length ? Math.round((correct / resolved.length) * 100) : 0,
    resolvedCount: resolved.length,
    pendingCount: votes.filter((v) => {
      if (v.is_correct !== null) return false;
      const q = db.questions.find((x) => x.id === v.question_id);
      return !!q && q.resolution !== "consensus"; // opinion polls aren't a "pending result"
    }).length,
    correctCount: correct,
    wrongCount: resolved.length - correct,
    currentStreak: user ? effectiveStreak(user) : 0,
    longestStreak: user?.longest_streak ?? 0,
    leaguesCount: leagues.length,
    bestLeague: leagues.find((l) => l.rank === 1) ?? leagues[0] ?? null,
    leagues,
    categories,
    recent,
  };
}

// --- Achievements / tags ---------------------------------------------------

/** Compute which tags ("תגים") a user has earned + the locked ones (the tasks). */
export async function userAchievements(userId: string): Promise<{ badges: BadgeView[]; earnedCount: number }> {
  const db = await getDb();
  const user = db.users.find((u) => u.id === userId);
  const votes = db.votes.filter((v) => v.user_id === userId);
  const resolved = votes.filter((v) => v.is_correct !== null);
  const correctCount = resolved.filter((v) => v.is_correct).length;
  const accuracy = resolved.length ? Math.round((correctCount / resolved.length) * 100) : 0;

  const myLeagueIds = [...new Set(db.league_members.filter((m) => m.user_id === userId).map((m) => m.league_id))];

  let bestRank = Infinity;
  let isWeeklyChampion = false;
  let isLeagueBrain = false;
  let rankClimbed = false;
  for (const lid of myLeagueIds) {
    const rows = await leaderboard(lid);
    const mine = rows.find((r) => r.user.id === userId);
    // A rank counts toward prestige tags only if it was actually earned: the user
    // has points AND finished above at least one real competitor. This blocks the
    // "alone / empty league → instant מקום 1 → king/podium" exploit and the
    // alphabetical ties at zero points.
    const earnedRank = !!mine && mine.points > 0 && rows.length > mine.rank;
    if (mine && earnedRank) {
      bestRank = Math.min(bestRank, mine.rank);
      if (mine.prevRank != null && mine.prevRank > mine.rank) rankClimbed = true;
    }
    // "Brain" (top accuracy) needs at least two qualified players to beat.
    const eligible = rows.filter((r) => r.total >= 5);
    if (eligible.length >= 2) {
      const top = eligible.reduce((a, b) => (b.accuracy > a.accuracy ? b : a));
      if (top.user.id === userId) isLeagueBrain = true;
    }
    // Weekly champion only counts in a real (non-solo) league.
    if (rows.length >= 2) {
      const champ = await weeklyChampion(lid);
      if (champ && champ.user.id === userId) isWeeklyChampion = true;
    }
  }

  // Contrarian / brave / risk — by the league's option distribution per question.
  let contrarianWins = 0;
  let braveWin = false;
  let minorityPicks = 0;
  for (const v of votes) {
    const peers = db.votes.filter((x) => x.question_id === v.question_id && x.league_id === v.league_id);
    if (!peers.length) continue;
    const frac = peers.filter((x) => x.option_id === v.option_id).length / peers.length;
    if (frac < 0.35) minorityPicks += 1;
    if (v.is_correct) {
      if (frac < 0.25) contrarianWins += 1;
      if (frac < 0.5) braveWin = true;
    }
  }
  const riskLover = votes.length >= 8 && minorityPicks / votes.length >= 0.4;

  // Brought a friend: created a league that others joined.
  const broughtFriend = db.leagues
    .filter((l) => l.creator_id === userId)
    .some((l) => db.league_members.filter((m) => m.league_id === l.id).length > 1);

  const stats: AchievementStats = {
    bestRank,
    isWeeklyChampion,
    isLeagueBrain,
    rankClimbed,
    currentStreak: user ? effectiveStreak(user) : 0,
    longestStreak: user?.longest_streak ?? 0,
    correctCount,
    accuracy,
    resolvedCount: resolved.length,
    totalVotes: votes.length,
    leaguesCount: myLeagueIds.length,
    coins: user?.coins ?? 0,
    contrarianWins,
    braveWin,
    riskLover,
    broughtFriend,
  };
  return evaluateBadges(stats);
}

// --- Daily / weekly tasks --------------------------------------------------
export interface Task {
  id: string;
  emoji: string;
  title: string;
  progress: number;
  target: number;
  done: boolean;
  reward: number; // צ׳קלים granted when collected
  claimed: boolean; // already collected this period
}
export interface UserTasks { daily: Task[]; weekly: Task[]; collectable: number }

// Reward per task (collected once per period). Keep modest — play-money.
const TASK_REWARDS: Record<string, number> = {
  vote_today: 5, vote3_today: 10, trade_today: 5,
  days_week: 20, points_week: 30, trades_week: 15,
};

/** Light, action-oriented checklists — reset daily / weekly (Israeli time). */
export async function userTasks(userId: string): Promise<UserTasks> {
  const db = await getDb();
  const todayKey = jlmDateKey(new Date());
  const weekKey = jlmWeekStartIso();
  const weekStart = Date.parse(weekKey);
  const myVotes = db.votes.filter((v) => v.user_id === userId);
  const myTrades = db.market_trades.filter((t) => t.user_id === userId);

  // Distinct questions answered today (a cross-league propagated answer is one question, not many).
  const votesToday = new Set(
    myVotes.filter((v) => jlmDateKey(new Date(v.voted_at)) === todayKey).map((v) => v.question_id),
  ).size;
  const tradesToday = myTrades.filter((t) => jlmDateKey(new Date(t.created_at)) === todayKey).length;
  const daysThisWeek = new Set(
    myVotes.filter((v) => Date.parse(v.voted_at) >= weekStart).map((v) => jlmDateKey(new Date(v.voted_at))),
  ).size;
  const resolvedAt = new Map<string, number>();
  for (const q of db.questions) if (q.resolves_at) resolvedAt.set(q.id, Date.parse(q.resolves_at));
  const weeklyPoints = myVotes.reduce((s, v) => {
    const t = resolvedAt.get(v.question_id);
    return v.is_correct !== null && t !== undefined && t >= weekStart ? s + v.points_awarded : s;
  }, 0);
  const tradesThisWeek = myTrades.filter((t) => Date.parse(t.created_at) >= weekStart).length;

  // Which rewards has this user already collected this period?
  const { data: claims } = await admin().from("task_claims").select("task_key, period").eq("user_id", userId);
  const claimedSet = new Set((claims ?? []).map((c) => `${c.task_key}|${c.period}`));

  const mk = (id: string, emoji: string, title: string, progress: number, target: number, period: string): Task => ({
    id, emoji, title,
    progress: Math.min(progress, target),
    target,
    done: progress >= target,
    reward: TASK_REWARDS[id] ?? 0,
    claimed: claimedSet.has(`${id}|${period}`),
  });

  const daily = [
    mk("vote_today", "🎯", "נחשו לפחות שאלה אחת היום", votesToday, 1, todayKey),
    mk("vote3_today", "📅", "ענו על 3 שאלות היום", votesToday, 3, todayKey),
    mk("trade_today", "📈", "בצעו עסקה אחת בשוק היום", tradesToday, 1, todayKey),
  ];
  const weekly = [
    mk("days_week", "🔥", "נחשו ב-4 ימים השבוע", daysThisWeek, 4, weekKey),
    mk("points_week", "⭐", "צברו 50 נקודות השבוע", weeklyPoints, 50, weekKey),
    mk("trades_week", "💹", "בצעו 3 עסקאות בשוק השבוע", tradesThisWeek, 3, weekKey),
  ];
  const collectable = [...daily, ...weekly]
    .filter((t) => t.done && !t.claimed)
    .reduce((s, t) => s + t.reward, 0);
  return { daily, weekly, collectable };
}

/** Collect צ׳קלים for every completed-but-unclaimed task. Idempotent via the
 * task_claims PK (claim each before granting). Returns coins granted. */
export async function claimTaskRewards(userId: string): Promise<number> {
  const t = await userTasks(userId);
  const sb = admin();
  const todayKey = jlmDateKey(new Date());
  const weekKey = jlmWeekStartIso();
  let granted = 0;
  const claim = async (task: Task, period: string) => {
    if (!task.done || task.claimed || task.reward <= 0) return;
    const ins = await sb.from("task_claims").insert({ user_id: userId, task_key: task.id, period, created_at: new Date().toISOString() });
    if (!ins.error) { await adjustCoins(userId, task.reward); granted += task.reward; }
  };
  for (const task of t.daily) await claim(task, todayKey);
  for (const task of t.weekly) await claim(task, weekKey);
  return granted;
}

// --- Admin metrics (the five) ----------------------------------------------
export interface AdminMetrics {
  totalUsers: number;
  totalLeagues: number;
  votesToday: number;
  questionsToday: number;
  avgVotesPerQuestionToday: number;
}

export async function adminMetrics(): Promise<AdminMetrics> {
  const db = await getDb();
  const today = jlmDateKey(new Date());
  const votesToday = db.votes.filter((v) => jlmDateKey(new Date(v.voted_at)) === today).length;
  const questionsToday = db.questions.filter((q) => jlmDateKey(new Date(q.opens_at)) === today).length;
  return {
    totalUsers: db.users.length,
    totalLeagues: db.leagues.length,
    votesToday,
    questionsToday,
    avgVotesPerQuestionToday: questionsToday ? Math.round((votesToday / questionsToday) * 10) / 10 : 0,
  };
}

export async function allQuestionsForAdmin(): Promise<Question[]> {
  return [...(await getDb()).questions].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

// --- Advanced owner analytics ----------------------------------------------
// One aggregation pass over the snapshot that powers the admin dashboard. Kept
// in the data layer so the page stays a thin view. Everything here is read-only.
export interface AdminDashboard {
  totals: {
    users: number;
    activeUsers7d: number;
    leagues: number;
    publicLeagues: number;
    questions: number;
    votes: number;
    bannedUsers: number;
  };
  today: { votes: number; questions: number; activeUsers: number; avgVotesPerQuestion: number };
  engagement: { dau: number; wau: number; stickiness: number; avgLeaguesPerUser: number; usersWithStreak: number; newUsers7d: number };
  market: { coins: number; bets: number; volume: number; openMarkets: number; resolvedMarkets: number };
  questionsByStatus: Record<QuestionStatus, number>;
  votesPerDay: { date: string; label: string; votes: number }[];
  categories: { name: string; questions: number; votes: number }[];
  topUsers: { name: string; color: string; icon?: string; points: number; accuracy: number; votes: number; streak: number }[];
  leagues: { id: string; name: string; isPublic: boolean; members: number; votes: number; lastActivity: string | null }[];
  needsResolution: number;
}

export async function adminDashboard(): Promise<AdminDashboard> {
  await tickStatuses(); // keep "closed / awaiting resolution" counts accurate
  const db = await getDb();
  const now = Date.now();
  const todayKey = jlmDateKey(new Date(now));
  const weekCutoff = now - 7 * 86400_000;

  // Single pass: per-day vote counts, today's voters, weekly-active users.
  const perDay = new Map<string, number>();
  const todayVoters = new Set<string>();
  const weekActive = new Set<string>();
  for (const v of db.votes) {
    const key = jlmDateKey(new Date(v.voted_at));
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
    if (key === todayKey) todayVoters.add(v.user_id);
    if (Date.parse(v.voted_at) >= weekCutoff) weekActive.add(v.user_id);
  }

  // Last 14 days as an ordered series for the chart.
  const votesPerDay: AdminDashboard["votesPerDay"] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * 86400_000);
    const p = jlmParts(d);
    const key = jlmDateKey(d);
    votesPerDay.push({ date: key, label: `${p.day}.${p.month}`, votes: perDay.get(key) ?? 0 });
  }

  const questionsByStatus: Record<QuestionStatus, number> = {
    draft: 0, open: 0, closed: 0, resolved: 0, cancelled: 0,
  };
  for (const q of db.questions) questionsByStatus[q.status]++;

  const categories = db.categories
    .map((c) => {
      const qIds = new Set(db.questions.filter((q) => q.category_id === c.id).map((q) => q.id));
      return {
        name: c.name_he,
        questions: qIds.size,
        votes: db.votes.filter((v) => qIds.has(v.question_id)).length,
      };
    })
    .sort((a, b) => b.votes - a.votes);

  const topUsers = db.users
    .map((u) => {
      const votes = db.votes.filter((v) => v.user_id === u.id);
      const resolved = votes.filter((v) => v.is_correct !== null);
      const correct = resolved.filter((v) => v.is_correct).length;
      return {
        name: u.display_name,
        color: u.avatar_color,
        icon: u.avatar_icon,
        points: votes.reduce((s, v) => s + v.points_awarded, 0),
        accuracy: resolved.length ? Math.round((correct / resolved.length) * 100) : 0,
        votes: votes.length,
        streak: u.current_streak,
      };
    })
    .filter((u) => u.votes > 0)
    .sort((a, b) => b.points - a.points || b.votes - a.votes)
    .slice(0, 8);

  const marketQs = db.questions.filter((q) => q.is_market);
  const market = {
    coins: db.users.reduce((s, u) => s + (u.coins ?? 0), 0),
    bets: db.market_trades.length, // trades count
    volume: db.market_trades.reduce((s, t) => s + Math.abs(t.cost) + t.fee, 0),
    openMarkets: marketQs.filter((q) => q.status === "open").length,
    resolvedMarkets: marketQs.filter((q) => q.status === "resolved").length,
  };
  const newUsers7d = db.users.filter((u) => Date.parse(u.created_at) >= weekCutoff).length;

  const leagues = db.leagues
    .map((l) => {
      const lvotes = db.votes.filter((v) => v.league_id === l.id);
      const last = lvotes.reduce((mx, v) => Math.max(mx, Date.parse(v.voted_at)), 0);
      return {
        id: l.id,
        name: l.name,
        isPublic: !!l.is_public,
        members: db.league_members.filter((m) => m.league_id === l.id).length,
        votes: lvotes.length,
        lastActivity: last ? new Date(last).toISOString() : null,
      };
    })
    .sort((a, b) => b.votes - a.votes);

  const questionsToday = db.questions.filter((q) => jlmDateKey(new Date(q.opens_at)) === todayKey).length;
  const votesToday = perDay.get(todayKey) ?? 0;

  return {
    totals: {
      users: db.users.length,
      activeUsers7d: weekActive.size,
      leagues: db.leagues.length,
      publicLeagues: db.leagues.filter((l) => l.is_public).length,
      questions: db.questions.length,
      votes: db.votes.length,
      bannedUsers: db.users.filter((u) => u.banned).length,
    },
    today: {
      votes: votesToday,
      questions: questionsToday,
      activeUsers: todayVoters.size,
      avgVotesPerQuestion: questionsToday ? Math.round((votesToday / questionsToday) * 10) / 10 : 0,
    },
    engagement: {
      dau: todayVoters.size,
      wau: weekActive.size,
      stickiness: weekActive.size ? Math.round((todayVoters.size / weekActive.size) * 100) : 0,
      avgLeaguesPerUser: db.users.length ? Math.round((db.league_members.length / db.users.length) * 10) / 10 : 0,
      usersWithStreak: db.users.filter((u) => u.current_streak > 0).length,
      newUsers7d,
    },
    market,
    questionsByStatus,
    votesPerDay,
    categories,
    topUsers,
    leagues,
    needsResolution: questionsByStatus.closed,
  };
}

// --- Admin: questions + users management -----------------------------------
export interface AdminQuestionRow {
  q: Question;
  votes: number;
  bets: number;
  pool: number;
}

/** All questions with their total vote/bet counts, ordered for the admin list
 * (action-needed first: closed → open → draft → resolved → cancelled). */
export async function adminQuestionRows(): Promise<AdminQuestionRow[]> {
  await tickStatuses();
  const db = await getDb();
  const order: Record<QuestionStatus, number> = { closed: 0, open: 1, draft: 2, resolved: 3, cancelled: 4 };
  return [...db.questions]
    .map((q) => ({
      q,
      votes: db.votes.filter((v) => v.question_id === q.id).length,
      bets: db.market_trades.filter((t) => t.question_id === q.id).length,
      pool: db.market_trades.filter((t) => t.question_id === q.id).reduce((s, t) => s + Math.abs(t.cost) + t.fee, 0),
    }))
    .sort((a, b) => order[a.q.status] - order[b.q.status] || Date.parse(b.q.created_at) - Date.parse(a.q.created_at));
}

export interface AdminUserRow {
  id: string;
  name: string;
  color: string;
  icon?: string;
  email: string;
  banned: boolean;
  points: number;
  accuracy: number;
  votes: number;
  coins: number;
  streak: number;
  leagues: number;
}

export async function adminUsers(): Promise<AdminUserRow[]> {
  const db = await getDb();
  return db.users
    .map((u) => {
      const votes = db.votes.filter((v) => v.user_id === u.id);
      const resolved = votes.filter((v) => v.is_correct !== null);
      const correct = resolved.filter((v) => v.is_correct).length;
      return {
        id: u.id,
        name: u.display_name || "(ללא שם)",
        color: u.avatar_color,
        icon: u.avatar_icon,
        email: u.email ?? "",
        banned: u.banned,
        points: votes.reduce((s, v) => s + v.points_awarded, 0),
        accuracy: resolved.length ? Math.round((correct / resolved.length) * 100) : 0,
        votes: votes.length,
        coins: u.coins ?? 0,
        streak: u.current_streak,
        leagues: db.league_members.filter((m) => m.user_id === u.id).length,
      };
    })
    .sort((a, b) => Number(a.banned) - Number(b.banned) || b.points - a.points || b.coins - a.coins);
}

/** Ban / unban a user by id (admin tooling). */
export async function setUserBanned(userId: string, banned: boolean): Promise<void> {
  await admin().from("users").update({ banned }).eq("id", userId);
}

/** Cancel a question. Refunds market bets (league votes are simply unscored). */
export async function cancelQuestion(questionId: string): Promise<void> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || q.status === "resolved" || q.status === "cancelled") return;
  const sb = admin();
  // Atomic claim so a concurrent cancel/resolve can't double-refund.
  const claim = await sb.from("questions").update({ status: "cancelled" })
    .eq("id", questionId).neq("status", "resolved").neq("status", "cancelled")
    .select("id");
  if (!claim.data || claim.data.length === 0) return;
  // Give traders their צ׳קלים back so a cancelled market doesn't pocket stakes.
  if (q.is_market) await refundMarketTrades(questionId);
}

/**
 * Permanently delete a question (admin: removing an inappropriate one). Refunds
 * still-held market stakes first (skip if already resolved — the pool was paid
 * out), then deletes; votes, bets, and likes cascade away via FK.
 */
export async function deleteQuestion(questionId: string): Promise<void> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q) return;
  // Refund only if stakes are still held: a resolved question already paid out,
  // and a cancelled one was already refunded (refunding again would double-pay).
  if (q.is_market && q.status !== "resolved" && q.status !== "cancelled") await refundMarketTrades(questionId);
  await admin().from("questions").delete().eq("id", questionId);
}

/** Edit a question's fields (admin). Resolved/cancelled questions are frozen.
 * Status is kept coherent with the (possibly new) opens time. Editing options is
 * only ever exposed for drafts in the UI, so live votes are never orphaned. */
export async function updateQuestion(questionId: string, patch: {
  text_he?: string;
  category_id?: number;
  options?: { id: string; text_he: string }[];
  opens_at?: string;
  closes_at?: string;
  resolves_at?: string | null;
  resolve_rules?: string | null;
  needs_human_resolution?: boolean;
}): Promise<boolean> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || q.status === "resolved" || q.status === "cancelled") return false;
  const upd: Record<string, unknown> = {};
  if (patch.text_he != null) upd.text_he = patch.text_he.trim();
  if (patch.category_id != null) upd.category_id = patch.category_id;
  if (patch.options) upd.options = patch.options;
  if (patch.opens_at) upd.opens_at = patch.opens_at;
  if (patch.closes_at) upd.closes_at = patch.closes_at;
  if (patch.resolves_at !== undefined) upd.resolves_at = patch.resolves_at;
  if (patch.resolve_rules !== undefined) upd.resolve_rules = patch.resolve_rules?.trim() || null;
  if (patch.needs_human_resolution !== undefined) upd.needs_human_resolution = patch.needs_human_resolution;
  // Draft/open stay in sync with the opens time; closed stays closed.
  if (q.status === "draft" || q.status === "open") {
    const opens = patch.opens_at ?? q.opens_at;
    upd.status = Date.parse(opens) <= Date.now() ? "open" : "draft";
  }
  if (Object.keys(upd).length === 0) return true;
  let { error } = await admin().from("questions").update(upd).eq("id", questionId);
  if (error && "resolve_rules" in upd) {
    // Migration 0020 not run — apply the rest so the edit still lands.
    const { resolve_rules: _drop, ...rest } = upd;
    ({ error } = await admin().from("questions").update(rest).eq("id", questionId));
  }
  return !error;
}

/** Publish a draft right now — opens immediately (close/resolve times unchanged).
 * No-op unless it's a draft whose close time is still in the future. */
export async function publishQuestionNow(questionId: string): Promise<boolean> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || q.status !== "draft") return false;
  if (Date.parse(q.closes_at) <= Date.now()) return false; // would open already-closed
  const { error } = await admin().from("questions")
    .update({ status: "open", opens_at: new Date().toISOString() }).eq("id", questionId);
  return !error;
}

// --- Retention helpers -----------------------------------------------------

/** Social proof: how many league members have voted on a question. */
export async function questionVoteCount(questionId: string, leagueId: string): Promise<number> {
  return (await getDb()).votes.filter((v) => v.question_id === questionId && v.league_id === leagueId).length;
}

/** Per-option vote counts for a question across ALL leagues — drives the live
 * "how the crowd answered" split shown on opinion (consensus) polls once the user
 * has voted. Returned in the question's option order. */
export async function questionVoteDistribution(questionId: string): Promise<{ optionId: string; count: number }[]> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q) return [];
  // Count each user once (a vote propagates across their leagues with the same
  // answer, so dedupe by user to keep the crowd split honest).
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const v of db.votes) {
    if (v.question_id !== questionId || seen.has(v.user_id)) continue;
    seen.add(v.user_id);
    counts.set(v.option_id, (counts.get(v.option_id) ?? 0) + 1);
  }
  return q.options.map((o) => ({ optionId: o.id, count: counts.get(o.id) ?? 0 }));
}

// Daily streak: stored on the user, updated on the first vote of each day in
// any league. Gives an immediate reward at vote time, bridging the 12h+ gap
// until the "did I win?" payoff.
const STREAK_MILESTONES = new Set([7, 14, 30, 50, 100, 200, 365]);

export type StreakEventKind = "incremented" | "freeze_used" | "reset_to_1";
export interface StreakEvent {
  kind: StreakEventKind;
  streak: number;
  isMilestone: boolean;
  freezesRemaining: number;
}

/** Returns the month part ("Y-M") of a "Y-M-D" date key. */
function monthOf(dateKey: string): string {
  return dateKey.slice(0, dateKey.lastIndexOf("-"));
}

/**
 * Run the streak check at vote time. Mutates the user; caller persists. Returns
 * the event to celebrate, or null if this isn't the user's first vote today.
 */
/** The streak to DISPLAY right now. `current_streak` is only recomputed when the
 * user next votes, so a lapsed streak would otherwise keep showing its stale value
 * until then. This reflects reality immediately: a streak is still "alive" only if
 * the last vote was today or yesterday — or exactly two days ago with a freeze
 * still in hand to bridge the gap. Otherwise the window was missed → it's 0. Use
 * this everywhere the streak is shown (badge, push, profile); the stored value is
 * left untouched and only re-based on the next vote. */
export function effectiveStreak(
  user: Pick<User, "current_streak" | "last_vote_date" | "streak_freezes_available">,
  now: number = Date.now(),
): number {
  const s = user.current_streak ?? 0;
  if (s <= 0 || !user.last_vote_date) return 0;
  const today = jlmDateKey(new Date(now));
  const yesterday = jlmDateKey(new Date(now - 86400_000));
  const twoDaysAgo = jlmDateKey(new Date(now - 2 * 86400_000));
  if (user.last_vote_date === today || user.last_vote_date === yesterday) return s;
  if (user.last_vote_date === twoDaysAgo && (user.streak_freezes_available ?? 0) > 0) return s; // a freeze can still save it
  return 0; // window missed → the streak is already broken
}

/** True when the displayed streak is being kept alive by a freeze that hasn't
 * been spent yet — i.e. the last vote was two days ago but a freeze is in hand,
 * so the streak ISN'T broken; the user just needs to answer today to lock it in.
 * Drives the "❄️ מוקפא — ענו היום כדי להציל" hint, turning the scariest moment
 * (a missed day) into a return hook instead of a silent reset. */
export function isStreakFreezePending(
  user: Pick<User, "current_streak" | "last_vote_date" | "streak_freezes_available">,
  now: number = Date.now(),
): boolean {
  if ((user.current_streak ?? 0) <= 0 || !user.last_vote_date) return false;
  const today = jlmDateKey(new Date(now));
  if (user.last_vote_date === today) return false; // already saved today
  const twoDaysAgo = jlmDateKey(new Date(now - 2 * 86400_000));
  return user.last_vote_date === twoDaysAgo && (user.streak_freezes_available ?? 0) > 0;
}

function applyStreakOnVote(user: User): StreakEvent | null {
  const now = Date.now();
  const today = jlmDateKey(new Date(now));

  // One free streak-freeze granted on the first vote of each calendar month
  // (never accumulates beyond 1).
  if (!user.last_freeze_grant_date || monthOf(user.last_freeze_grant_date) !== monthOf(today)) {
    if (user.streak_freezes_available < 1) user.streak_freezes_available = 1;
    user.last_freeze_grant_date = today;
  }

  if (user.last_vote_date === today) return null; // already voted today

  const yesterday = jlmDateKey(new Date(now - 86400_000));
  const twoDaysAgo = jlmDateKey(new Date(now - 2 * 86400_000));

  let kind: StreakEventKind;
  if (user.last_vote_date === yesterday) {
    user.current_streak += 1;
    kind = "incremented";
  } else if (user.last_vote_date === twoDaysAgo && user.streak_freezes_available > 0) {
    user.streak_freezes_available -= 1; // streak preserved
    kind = "freeze_used";
  } else {
    user.current_streak = 1;
    kind = "reset_to_1";
  }
  user.last_vote_date = today;
  if (user.current_streak > user.longest_streak) user.longest_streak = user.current_streak;

  return {
    kind,
    streak: user.current_streak,
    isMilestone: kind === "incremented" && STREAK_MILESTONES.has(user.current_streak),
    freezesRemaining: user.streak_freezes_available,
  };
}

// --- Weekly champion -------------------------------------------------------
export interface WeeklyChampion {
  user: User;
  points: number;
  period: "last" | "current"; // a finished week's champion, or this week's leader
}

/**
 * The league's champion: prefers last completed Israeli week (a real "champion
 * of the week" moment); falls back to the current week's leader so the banner
 * is always populated. Results are bucketed by question.resolves_at.
 */
export async function weeklyChampion(leagueId: string): Promise<WeeklyChampion | null> {
  const db = await getDb();
  const thisStart = Date.parse(jlmWeekStartIso());
  const lastStart = thisStart - 7 * 86400_000;
  const banned = new Set(db.users.filter((u) => u.banned).map((u) => u.id));

  const topIn = (from: number, to: number): { id: string; points: number } | null => {
    const totals = new Map<string, number>();
    for (const v of db.votes) {
      if (v.league_id !== leagueId || !v.points_awarded || banned.has(v.user_id)) continue;
      const q = db.questions.find((x) => x.id === v.question_id);
      if (!q || !q.resolves_at) continue;
      const t = Date.parse(q.resolves_at);
      if (t < from || t >= to) continue;
      totals.set(v.user_id, (totals.get(v.user_id) ?? 0) + v.points_awarded);
    }
    let bestId: string | null = null;
    let best = 0;
    for (const [uid, pts] of totals) if (pts > best) { best = pts; bestId = uid; }
    return bestId ? { id: bestId, points: best } : null;
  };

  const last = topIn(lastStart, thisStart);
  if (last) {
    const u = db.users.find((x) => x.id === last.id);
    if (u) return { user: u, points: last.points, period: "last" };
  }
  const cur = topIn(thisStart, Date.now() + 1);
  if (cur) {
    const u = db.users.find((x) => x.id === cur.id);
    if (u) return { user: u, points: cur.points, period: "current" };
  }
  return null;
}

export interface RankMovement {
  current: number;
  prev: number | null;
  delta: number; // > 0 means climbed
  overtook: string | null; // who you passed (now directly behind you)
}

export async function getRankMovement(leagueId: string, userId: string): Promise<RankMovement | null> {
  const rows = await leaderboard(leagueId);
  const me = rows.find((r) => r.user.id === userId);
  if (!me) return null;
  const prev = me.prevRank;
  const delta = prev != null ? prev - me.rank : 0;
  const overtook = delta > 0 ? rows.find((r) => r.rank === me.rank + 1)?.user.display_name ?? null : null;
  return { current: me.rank, prev, delta, overtook };
}

// --- League trend (top-5 cumulative points over time) ----------------------
export interface LeagueTrendSeries {
  userId: string;
  name: string;
  color: string;
  icon?: string;
  rank: number;
  points: number; // current total (== last cumulative value)
  cumulative: number[]; // points at the end of each day in `labels`
}
export interface LeagueTrend {
  labels: string[]; // short Hebrew day labels ("7.6"), oldest → newest
  series: LeagueTrendSeries[]; // current top-5, in rank order
  hasData: boolean; // did any points land inside the window?
}

/**
 * Cumulative league points for the current top-5, sampled at the end of each of
 * the last `days` Israeli days. Points are bucketed by question.resolves_at —
 * the instant a question was scored — so each line steps up exactly when results
 * landed. A "race for the lead" view. Read-only; derived from the snapshot, no
 * writes and no effect on scoring.
 */
export async function leagueTrend(leagueId: string, days = 14): Promise<LeagueTrend> {
  const db = await getDb();
  const rows = await leaderboard(leagueId);
  const top = rows.slice(0, 5);

  // End-of-day boundaries (start of the following Israeli day), oldest → newest,
  // plus a short "d.m" label per day.
  const now = new Date();
  const boundaries: number[] = [];
  const labels: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const p = jlmParts(new Date(now.getTime() - i * 86400_000));
    labels.push(`${p.day}.${p.month}`);
    const dayStart = `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}T00:00`;
    boundaries.push(Date.parse(jlmWallClockToUtcIso(dayStart)) + 86400_000);
  }

  // Award instant per resolved question.
  const resolveAt = new Map<string, number>();
  for (const q of db.questions) {
    if (q.status === "resolved" && q.resolves_at) resolveAt.set(q.id, Date.parse(q.resolves_at));
  }

  let hasData = false;
  const series: LeagueTrendSeries[] = top.map((r) => {
    const events: { t: number; pts: number }[] = [];
    for (const v of db.votes) {
      if (v.user_id !== r.user.id || v.league_id !== leagueId || !v.points_awarded) continue;
      const t = resolveAt.get(v.question_id);
      if (t === undefined) continue;
      events.push({ t, pts: v.points_awarded });
    }
    const cumulative = boundaries.map((b) => events.reduce((s, e) => (e.t < b ? s + e.pts : s), 0));
    if (cumulative.some((c) => c > 0)) hasData = true;
    return {
      userId: r.user.id,
      name: r.user.display_name,
      color: r.user.avatar_color,
      icon: r.user.avatar_icon,
      rank: r.rank,
      points: r.points,
      cumulative,
    };
  });

  // Trim the flat dead zone on the left: a young league's first points may land
  // on day 12 of the 14-day window, leaving the chart empty until the far right.
  // Start one day before the first day anyone scored, so the lines climb from a
  // zero baseline at the left edge instead of crawling along the bottom.
  if (hasData) {
    let firstActive = labels.length - 1;
    for (const s of series) {
      const idx = s.cumulative.findIndex((c) => c > 0);
      if (idx !== -1 && idx < firstActive) firstActive = idx;
    }
    const start = Math.max(0, firstActive - 1);
    if (start > 0) {
      return {
        labels: labels.slice(start),
        series: series.map((s) => ({ ...s, cumulative: s.cumulative.slice(start) })),
        hasData,
      };
    }
  }

  return { labels, series, hasData };
}

// --- Prediction market (beta) ----------------------------------------------
// A parimutuel coin market. Fully separate from league scoring/streaks: bets
// live in market_bets, payouts touch only `coins`. None of the league logic
// above is affected.

/** Add coins to a user (e.g. the +25 invite bonus). */
export async function addCoins(userId: string, amount: number): Promise<void> {
  await adjustCoins(userId, amount);
}

export async function getUserCoins(userId: string): Promise<number> {
  return (await getUser(userId))?.coins ?? 0;
}

/** Open market questions (status 'open' + is_market), soonest-closing first. */
export async function getMarketQuestions(): Promise<Question[]> {
  await tickStatuses();
  return (await getDb())
    .questions.filter((q) => q.is_market && q.status === "open")
    .sort((a, b) => Date.parse(a.closes_at) - Date.parse(b.closes_at));
}

// q-vector: net shares outstanding per outcome, ordered like q.options.
function qVector(db: Database, q: Question): number[] {
  return q.options.map((o) =>
    db.market_trades
      .filter((t) => t.question_id === q.id && t.option_id === o.id)
      .reduce((s, t) => s + t.shares, 0),
  );
}

/** Per-trade share cap (tighter for brand-new accounts). */
function maxSharesFor(u: User): number {
  const isNew = (Date.now() - Date.parse(u.created_at)) / 3600_000 < NEW_USER_HOURS;
  return isNew ? NEW_USER_MAX_SHARES_PER_TRADE : MAX_SHARES_PER_TRADE;
}

/** Rate limit + new-user guardrail on trade frequency (anti-bot). */
function tradeGuard(db: Database, u: User): { ok: boolean; error?: string } {
  const now = Date.now();
  const isNew = (now - Date.parse(u.created_at)) / 3600_000 < NEW_USER_HOURS;
  const maxPerMin = isNew ? NEW_USER_MAX_TRADES_PER_MIN : TRADE_MAX_PER_MIN;
  const mine = db.market_trades.filter((t) => t.user_id === u.id);
  const recent = mine.filter((t) => now - Date.parse(t.created_at) < 60_000);
  if (recent.length >= maxPerMin) return { ok: false, error: "rate" };
  const last = mine.reduce((m, t) => Math.max(m, Date.parse(t.created_at)), 0);
  if (last && now - last < TRADE_MIN_INTERVAL_MS) return { ok: false, error: "rate" };
  return { ok: true };
}

export interface MarketOutcome { id: string; text_he: string; price: number; shares: number }
export interface MarketState {
  options: MarketOutcome[]; // price = implied probability (0..1)
  q: number[]; // net shares per outcome, for client-side cost preview
  b: number; // liquidity/depth parameter
  boundedLoss: number; // max subsidy the AMM can pay out (b·ln n)
  tradeCount: number;
  traderCount: number;
  volume: number; // total צ׳קלים that changed hands on this market (|cost| + fee)
}

/** Live LMSR state of a market question: prices, q-vector, depth, bounded loss. */
export async function marketState(questionId: string): Promise<MarketState | null> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q) return null;
  const qv = qVector(db, q);
  const prices = lmsrPrices(qv, LMSR_B);
  const trades = db.market_trades.filter((t) => t.question_id === questionId);
  return {
    options: q.options.map((o, i) => ({ id: o.id, text_he: o.text_he, price: prices[i], shares: qv[i] })),
    q: qv,
    b: LMSR_B,
    boundedLoss: Math.round(lmsrBoundedLoss(q.options.length, LMSR_B)),
    tradeCount: trades.length,
    traderCount: new Set(trades.map((t) => t.user_id)).size,
    volume: Math.round(trades.reduce((s, t) => s + Math.abs(t.cost) + t.fee, 0)),
  };
}

export interface MarketPriceHistory {
  optionText: string[];
  series: number[][]; // per option: price % (0..100) after each step
  labels: string[]; // short time label per step
  times: number[]; // epoch ms per step (for client-side time-range zoom)
}

/** Reconstruct the price-over-time of a market by replaying its trade log
 * through the LMSR cost function. For the Polymarket-style detail chart. */
export async function marketPriceHistory(questionId: string): Promise<MarketPriceHistory | null> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q) return null;
  const idx: Record<string, number> = {};
  q.options.forEach((o, i) => (idx[o.id] = i));
  const trades = db.market_trades
    .filter((t) => t.question_id === questionId)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const qv = new Array(q.options.length).fill(0);
  const steps: { at: string; prices: number[] }[] = [{ at: q.opens_at, prices: lmsrPrices(qv, LMSR_B) }];
  for (const t of trades) {
    qv[idx[t.option_id]] += t.shares;
    steps.push({ at: t.created_at, prices: lmsrPrices(qv, LMSR_B) });
  }
  const label = (iso: string) => {
    const p = jlmParts(new Date(iso));
    return `${p.day}.${p.month} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  };
  return {
    optionText: q.options.map((o) => o.text_he),
    series: q.options.map((_, i) => steps.map((s) => Math.round(s.prices[i] * 100))),
    labels: steps.map((s) => label(s.at)),
    times: steps.map((s) => Date.parse(s.at)),
  };
}

/** The user's net shares per outcome for a question. */
export async function userHolding(userId: string, questionId: string): Promise<Record<string, number>> {
  const db = await getDb();
  const out: Record<string, number> = {};
  for (const t of db.market_trades) {
    if (t.user_id !== userId || t.question_id !== questionId) continue;
    out[t.option_id] = (out[t.option_id] ?? 0) + t.shares;
  }
  return out;
}

/** Buy `shares` of an outcome from the AMM. Charges the LMSR cost + a fee. */
export async function buyShares(
  userId: string, questionId: string, optionId: string, shares: number,
): Promise<{ ok: boolean; error?: string; cost?: number; fee?: number }> {
  await tickStatuses();
  const db = await getDb();
  const u = db.users.find((x) => x.id === userId);
  const q = db.questions.find((x) => x.id === questionId);
  if (!u || !q || !q.is_market) return { ok: false, error: "unavailable" };
  if (u.banned) return { ok: false, error: "unavailable" };
  if (q.status !== "open") return { ok: false, error: "closed" };
  const i = q.options.findIndex((o) => o.id === optionId);
  if (i < 0) return { ok: false, error: "option" };
  const n = Math.floor(shares);
  if (!Number.isFinite(n) || n < 1) return { ok: false, error: "amount" };
  if (n > maxSharesFor(u)) return { ok: false, error: "size" };
  const guard = tradeGuard(db, u);
  if (!guard.ok) return { ok: false, error: guard.error };

  const gross = lmsrTradeCost(qVector(db, q), i, n, LMSR_B);
  const cost = Math.max(1, Math.ceil(gross)); // round up — keeps the AMM solvent
  const fee = Math.ceil(cost * TRADE_FEE_RATE);
  const total = cost + fee;
  if (total > u.coins) return { ok: false, error: "balance" }; // fast snapshot check

  const trade = {
    id: genId(), user_id: userId, question_id: questionId, option_id: optionId,
    shares: n, cost, fee, created_at: new Date().toISOString(),
  };
  // Atomic spend so concurrent trades can't overspend / drive a balance negative
  // (the snapshot check above can race). Falls back to read-modify-write if the
  // try_spend_coins RPC (migration 0008) isn't deployed yet.
  const spend = await admin().rpc("try_spend_coins", { p_user: userId, p_amount: total });
  if (spend.error) {
    const ins = await admin().from("market_trades").insert(trade);
    if (ins.error) return { ok: false, error: "unavailable" };
    await adjustCoins(userId, -total);
    return { ok: true, cost, fee };
  }
  if (spend.data !== true) return { ok: false, error: "balance" };
  const ins = await admin().from("market_trades").insert(trade);
  if (ins.error) { await adjustCoins(userId, total); return { ok: false, error: "unavailable" }; } // refund the spend
  return { ok: true, cost, fee };
}

/** Sell `shares` back to the AMM (only shares the user holds). */
export async function sellShares(
  userId: string, questionId: string, optionId: string, shares: number,
): Promise<{ ok: boolean; error?: string; proceeds?: number; fee?: number }> {
  await tickStatuses();
  const db = await getDb();
  const u = db.users.find((x) => x.id === userId);
  const q = db.questions.find((x) => x.id === questionId);
  if (!u || !q || !q.is_market) return { ok: false, error: "unavailable" };
  if (u.banned) return { ok: false, error: "unavailable" };
  if (q.status !== "open") return { ok: false, error: "closed" };
  const i = q.options.findIndex((o) => o.id === optionId);
  if (i < 0) return { ok: false, error: "option" };
  const n = Math.floor(shares);
  if (!Number.isFinite(n) || n < 1) return { ok: false, error: "amount" };
  if (n > maxSharesFor(u)) return { ok: false, error: "size" };
  const guard = tradeGuard(db, u);
  if (!guard.ok) return { ok: false, error: guard.error };

  const held = db.market_trades
    .filter((t) => t.user_id === userId && t.question_id === questionId && t.option_id === optionId)
    .reduce((s, t) => s + t.shares, 0);
  if (n > held) return { ok: false, error: "holding" };

  const gross = lmsrTradeCost(qVector(db, q), i, -n, LMSR_B); // negative
  const proceedsGross = Math.max(0, Math.floor(-gross)); // round down — AMM-safe
  if (proceedsGross < 1) return { ok: false, error: "amount" }; // don't burn a share for 0
  const fee = Math.floor(proceedsGross * TRADE_FEE_RATE);
  const net = proceedsGross - fee;

  // Settle atomically: a single SECURITY DEFINER function locks the user row,
  // re-checks holdings against the committed trade log, inserts the sell, and
  // credits the proceeds — so concurrent sells of the same position can't
  // oversell and mint coins (the snapshot `held` check above can race). Falls
  // back to the (non-atomic) read path if try_sell_shares isn't deployed yet.
  const sold = await admin().rpc("try_sell_shares", {
    p_user: userId, p_question: questionId, p_option: optionId,
    p_amount: n, p_cost: -proceedsGross, p_fee: fee, p_net: net,
  });
  if (sold.error) {
    const ins = await admin().from("market_trades").insert({
      id: genId(), user_id: userId, question_id: questionId, option_id: optionId,
      shares: -n, cost: -proceedsGross, fee, created_at: new Date().toISOString(),
    });
    if (ins.error) return { ok: false, error: "unavailable" };
    await adjustCoins(userId, net);
    return { ok: true, proceeds: net, fee };
  }
  if (sold.data !== true) return { ok: false, error: "holding" };
  return { ok: true, proceeds: net, fee };
}

/** Refund each trader their net צ׳קלים-in on this question (cancel/delete).
 * Reads the trade log fresh so a trade that landed after the request's snapshot
 * isn't missed. */
async function refundMarketTrades(questionId: string): Promise<void> {
  const { data: trades } = await admin()
    .from("market_trades").select("user_id, cost, fee").eq("question_id", questionId);
  const byUser = new Map<string, number>();
  for (const t of trades ?? []) byUser.set(t.user_id, (byUser.get(t.user_id) ?? 0) + t.cost + t.fee);
  for (const [uid, paid] of byUser) if (paid > 0) await adjustCoins(uid, paid);
}

/**
 * Resolve a market question (LMSR settlement): every share of the winning
 * outcome pays 1 צ׳קל; losing shares pay 0. Idempotent via an atomic claim.
 */
export async function resolveMarketQuestion(questionId: string, correctOptionId: string): Promise<boolean> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q || !q.is_market) return false;
  if (q.status === "resolved" || q.status === "cancelled") return false;
  if (!q.options.some((o) => o.id === correctOptionId)) return false;
  const sb = admin();
  const claim = await sb.from("questions")
    .update({ correct_option_id: correctOptionId, status: "resolved", resolves_at: new Date().toISOString() })
    .eq("id", questionId).neq("status", "resolved").neq("status", "cancelled")
    .select("id");
  if (!claim.data || claim.data.length === 0) return false;

  // Pay each holder 1 צ׳קל per net winning share — read the log fresh so a trade
  // that committed after this request's snapshot is still settled.
  const { data: trades } = await sb
    .from("market_trades").select("user_id, shares").eq("question_id", questionId).eq("option_id", correctOptionId);
  const byUser = new Map<string, number>();
  for (const t of trades ?? []) byUser.set(t.user_id, (byUser.get(t.user_id) ?? 0) + t.shares);
  for (const [uid, sh] of byUser) if (sh > 0) await adjustCoins(uid, sh);
  return true;
}

export interface PendingQuestion {
  id: string;
  text_he: string;
  category: string;
  categorySlug: string;
  options: { id: string; text_he: string }[];
  is_market: boolean;
  closes_at: string;
  resolves_at: string | null;
  resolution_meta?: ResolutionMeta | null; // hint for the deterministic resolvers
}

/** Questions whose resolve-time has passed but that aren't settled yet — the
 * work list for an auto-resolution agent (see /api/questions/pending-resolution). */
export async function pendingResolutionQuestions(): Promise<PendingQuestion[]> {
  await tickStatuses();
  const db = await getDb();
  const now = Date.now();
  const catById = new Map(db.categories.map((c) => [c.id, c]));
  return db.questions
    .filter((q) =>
      q.status !== "resolved" && q.status !== "cancelled" &&
      !q.correct_option_id &&
      !q.needs_human_resolution &&
      q.resolves_at != null && Date.parse(q.resolves_at) <= now)
    .sort((a, b) => Date.parse(a.resolves_at!) - Date.parse(b.resolves_at!))
    .map((q) => ({
      id: q.id,
      text_he: q.text_he,
      category: catById.get(q.category_id)?.name_he ?? "",
      categorySlug: catById.get(q.category_id)?.slug ?? "",
      options: q.options.map((o) => ({ id: o.id, text_he: o.text_he })),
      is_market: !!q.is_market,
      closes_at: q.closes_at,
      resolves_at: q.resolves_at ?? null,
      resolution_meta: q.resolution_meta ?? null,
    }));
}

export interface CoinRow { user: User; coins: number; rank: number }
/** The צ׳קלים table — ranked by each player's actual coin balance (the same
 * number shown in their header coin tag), so the table always matches reality.
 * Everyone is included (the owner too); only banned users drop off. Open-position
 * value lives in the separate "תיק" portfolio tag, not here. */
export async function coinLeaderboard(): Promise<CoinRow[]> {
  const rows = (await getDb())
    .users.filter((u) => !u.banned)
    .map((u) => ({ user: u, coins: u.coins, rank: 0 }));
  rows.sort((a, b) => b.coins - a.coins || a.user.display_name.localeCompare(b.user.display_name, "he"));
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

export interface PositionRow {
  question: Question;
  optionId: string;
  optionText: string;
  shares: number; // net shares still held
  invested: number; // net צ׳קלים put in (cost + fees), floored at 0
  status: "open" | "won" | "lost";
  payout: number; // settled coins (1 per winning share; 0 otherwise)
}

/** The user's open + settled LMSR positions (net shares per question/outcome). */
export async function userMarketPositions(userId: string): Promise<PositionRow[]> {
  const db = await getDb();
  const agg = new Map<string, { qid: string; optionId: string; shares: number; invested: number; lastAt: number }>();
  for (const t of db.market_trades) {
    if (t.user_id !== userId) continue;
    const key = `${t.question_id}|${t.option_id}`;
    const a = agg.get(key) ?? { qid: t.question_id, optionId: t.option_id, shares: 0, invested: 0, lastAt: 0 };
    a.shares += t.shares;
    a.invested += t.cost + t.fee;
    a.lastAt = Math.max(a.lastAt, Date.parse(t.created_at));
    agg.set(key, a);
  }
  const rows: PositionRow[] = [];
  for (const a of agg.values()) {
    if (a.shares <= 0) continue; // fully sold / closed
    const question = db.questions.find((x) => x.id === a.qid);
    if (!question) continue;
    let status: "open" | "won" | "lost" = "open";
    let payout = 0;
    if (question.status === "resolved") {
      const won = a.optionId === question.correct_option_id;
      status = won ? "won" : "lost";
      payout = won ? a.shares : 0;
    }
    rows.push({
      question,
      optionId: a.optionId,
      optionText: question.options.find((o) => o.id === a.optionId)?.text_he ?? "",
      shares: a.shares,
      invested: Math.max(0, a.invested),
      status,
      payout,
    });
  }
  // Open positions first, then most recent.
  return rows.sort((x, y) =>
    (x.status === "open" ? 0 : 1) - (y.status === "open" ? 0 : 1)
    || Date.parse(y.question.closes_at) - Date.parse(x.question.closes_at),
  );
}

export interface PortfolioPosition {
  questionId: string;
  questionText: string;
  optionText: string;
  shares: number;
  invested: number; // צ׳קלים put in (cost + fees), net of sells
  value: number;    // current worth: open = shares × price; won = shares; lost = 0
  pct: number;      // current implied % of the held option
  status: "open" | "won" | "lost";
}
export interface Portfolio {
  cash: number;            // free צ׳קלים balance
  positionsValue: number;  // current mark-to-market of OPEN positions only
  total: number;           // cash + positionsValue (net worth)
  positions: PortfolioPosition[]; // open first, by value
}

/** The user's market portfolio: free cash + the live worth of every holding.
 * Open positions are marked-to-market at the current LMSR price; resolved ones
 * already settled into cash, so they don't add to positionsValue (shown for
 * history). Drives the header portfolio tag + its positions modal. */
export async function userPortfolio(userId: string): Promise<Portfolio> {
  const db = await getDb();
  const cash = db.users.find((u) => u.id === userId)?.coins ?? 0;
  const agg = new Map<string, { qid: string; optionId: string; shares: number; invested: number }>();
  for (const t of db.market_trades) {
    if (t.user_id !== userId) continue;
    const key = `${t.question_id}|${t.option_id}`;
    const a = agg.get(key) ?? { qid: t.question_id, optionId: t.option_id, shares: 0, invested: 0 };
    a.shares += t.shares;
    a.invested += t.cost + t.fee;
    agg.set(key, a);
  }
  const positions: PortfolioPosition[] = [];
  let positionsValue = 0;
  for (const a of agg.values()) {
    if (a.shares <= 0) continue;
    const q = db.questions.find((x) => x.id === a.qid);
    if (!q) continue;
    const i = q.options.findIndex((o) => o.id === a.optionId);
    const price = i >= 0 ? lmsrPrices(qVector(db, q), LMSR_B)[i] : 0;
    let status: "open" | "won" | "lost" = "open";
    let value = Math.round(a.shares * price);
    if (q.status === "resolved") {
      const won = a.optionId === q.correct_option_id;
      status = won ? "won" : "lost";
      value = won ? a.shares : 0;
    }
    if (status === "open") positionsValue += value;
    positions.push({
      questionId: q.id,
      questionText: q.text_he,
      optionText: q.options.find((o) => o.id === a.optionId)?.text_he ?? "",
      shares: a.shares,
      invested: Math.max(0, Math.round(a.invested)),
      value,
      pct: Math.round(price * 100),
      status,
    });
  }
  positions.sort((x, y) =>
    (x.status === "open" ? 0 : 1) - (y.status === "open" ? 0 : 1) || y.value - x.value,
  );
  positionsValue = Math.round(positionsValue);
  return { cash, positionsValue, total: cash + positionsValue, positions };
}

// --- Market: likes + bet detail --------------------------------------------

/** Like counts + whether the given user liked, keyed by question id. */
export async function questionLikes(userId: string): Promise<Map<string, { count: number; liked: boolean }>> {
  const db = await getDb();
  const map = new Map<string, { count: number; liked: boolean }>();
  for (const l of db.question_likes) {
    const e = map.get(l.question_id) ?? { count: 0, liked: false };
    e.count += 1;
    if (l.user_id === userId) e.liked = true;
    map.set(l.question_id, e);
  }
  return map;
}

/** Toggle a like on a question. Returns the new state + count (optimistic). */
export async function toggleQuestionLike(userId: string, questionId: string): Promise<{ liked: boolean; count: number }> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  if (!q) return { liked: false, count: 0 };
  const existing = db.question_likes.some((l) => l.user_id === userId && l.question_id === questionId);
  const sb = admin();
  if (existing) {
    await sb.from("question_likes").delete().eq("user_id", userId).eq("question_id", questionId);
  } else {
    await sb.from("question_likes").insert({ user_id: userId, question_id: questionId, created_at: new Date().toISOString() });
  }
  const base = db.question_likes.filter((l) => l.question_id === questionId).length;
  return { liked: !existing, count: Math.max(0, existing ? base - 1 : base + 1) };
}

export interface MarketHolder {
  name: string;
  color: string;
  icon?: string;
  optionId: string;
  optionText: string;
  shares: number;
  invested: number; // net צ׳קלים put into this position (incl. fees, clamped ≥0)
}
export interface MarketTradeRow {
  name: string;
  color: string;
  icon?: string;
  optionText: string;
  shares: number; // absolute
  coins: number; // absolute צ׳קלים moved (incl. fee)
  side: "buy" | "sell";
  at: string;
}
export interface MarketBetDetail {
  topHolders: MarketHolder[];
  lastTrades: MarketTradeRow[];
  traderCount: number;
  holdersTotal: number; // total distinct (user,option) positions with shares > 0
  tradesTotal: number;  // total trades on this market
}

/** Biggest holders + most recent trades on a market question (detail panel).
 * Option id/text + amount invested are included so the Manifold-style holders
 * view can group by outcome and show "to win" / "spent". */
export async function marketBetDetail(
  questionId: string, holdersLimit = 8, tradesLimit = 8,
): Promise<MarketBetDetail> {
  const db = await getDb();
  const q = db.questions.find((x) => x.id === questionId);
  const trades = db.market_trades.filter((t) => t.question_id === questionId);
  const optText = (id: string) => q?.options.find((o) => o.id === id)?.text_he ?? "";
  const userOf = (uid: string) => db.users.find((u) => u.id === uid);

  // Net holdings + net coins invested per (user, option).
  const holds = new Map<string, { uid: string; option: string; shares: number; invested: number }>();
  for (const t of trades) {
    const key = `${t.user_id}|${t.option_id}`;
    const h = holds.get(key) ?? { uid: t.user_id, option: t.option_id, shares: 0, invested: 0 };
    h.shares += t.shares;
    h.invested += t.cost + t.fee; // cost is signed (+buy / -sell); fee always paid
    holds.set(key, h);
  }
  const positive = [...holds.values()].filter((h) => h.shares > 0);
  const topHolders: MarketHolder[] = positive
    .sort((a, b) => b.shares - a.shares)
    .slice(0, holdersLimit)
    .map((h) => {
      const u = userOf(h.uid);
      return {
        name: u?.display_name ?? "—", color: u?.avatar_color ?? "#8893a8", icon: u?.avatar_icon,
        optionId: h.option, optionText: optText(h.option), shares: h.shares,
        invested: Math.max(0, Math.round(h.invested)),
      };
    });

  const lastTrades: MarketTradeRow[] = [...trades]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, tradesLimit)
    .map((t) => {
      const u = userOf(t.user_id);
      return {
        name: u?.display_name ?? "—", color: u?.avatar_color ?? "#8893a8", icon: u?.avatar_icon,
        optionText: optText(t.option_id), shares: Math.abs(t.shares),
        coins: Math.abs(t.cost) + t.fee, side: t.shares >= 0 ? "buy" : "sell", at: t.created_at,
      };
    });

  return {
    topHolders, lastTrades,
    traderCount: new Set(trades.map((t) => t.user_id)).size,
    holdersTotal: positive.length,
    tradesTotal: trades.length,
  };
}

// --- Feedback / suggestions ------------------------------------------------

/** Store a user suggestion. Returns false if the message is empty/too short. */
export async function submitFeedback(userId: string, message: string): Promise<boolean> {
  const m = message.trim().slice(0, 2000);
  if (m.length < 3) return false;
  const { error } = await admin().from("feedback").insert({
    id: genId(), user_id: userId, message: m, created_at: new Date().toISOString(), resolved: false,
  });
  return !error;
}

/** All feedback, newest first (admin). Queried directly (not in the snapshot). */
export async function getFeedback(): Promise<Feedback[]> {
  const { data, error } = await admin()
    .from("feedback").select("*").order("created_at", { ascending: false }).limit(300);
  if (error) return [];
  return (data ?? []) as Feedback[];
}

export async function setFeedbackResolved(id: string, resolved: boolean): Promise<void> {
  await admin().from("feedback").update({ resolved }).eq("id", id);
}
