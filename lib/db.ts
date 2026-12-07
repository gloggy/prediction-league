import { cache } from "react";
import { randomInt } from "crypto";
import { createAdminClient } from "./supabase/admin";
import type {
  Category, Database, League, LeagueCategory, LeagueMember,
  MarketBet, MarketTrade, OpinionPost, OpinionPostLike, PushSubscription, Question, QuestionComment, QuestionLike, User, Vote,
} from "./types";

// Production data source. A single round-trip loads a full snapshot of all eight
// tables via the service-role admin client (RLS bypassed — authorization is
// enforced in the page/action guards, not the query). React `cache()` dedupes so
// every read within one request/render sees one consistent snapshot. Writes go
// straight to Supabase (see lib/data.ts) and become visible on the next request,
// when `cache()` is fresh again.
//
// This is the "load everything" model: fine for 30-50 testers, trivial to reason
// about, and a clean swap from the old JSON store (the in-memory compute in
// lib/data.ts is unchanged). Move hot reads to scoped queries before real scale.

export const getDb = cache(async (): Promise<Database> => {
  const sb = createAdminClient();
  const [users, categories, leagues, leagueCategories, leagueMembers, questions, votes, marketBets, questionLikes, marketTrades, opinionPosts, opinionPostLikes, questionComments, pushSubscriptions] =
    await Promise.all([
      sb.from("users").select("*"),
      sb.from("categories").select("*"),
      sb.from("leagues").select("*"),
      sb.from("league_categories").select("*"),
      sb.from("league_members").select("*"),
      sb.from("questions").select("*"),
      sb.from("votes").select("*"),
      sb.from("market_bets").select("*"),
      sb.from("question_likes").select("*"),
      sb.from("market_trades").select("*"),
      sb.from("opinion_posts").select("*"),
      sb.from("opinion_post_likes").select("*"),
      sb.from("question_comments").select("*"),
      sb.from("push_subscriptions").select("*"),
    ]);

  // question_likes / market_trades / opinion_* / question_comments /
  // push_subscriptions are excluded from the fatal check: if their migration
  // (0006 / 0007 / 0016 / 0017 / 0022) hasn't run the table is missing —
  // degrade to empty rather than crash the app.
  const failed = [users, categories, leagues, leagueCategories, leagueMembers, questions, votes, marketBets]
    .find((r) => r.error);
  if (failed?.error) throw new Error(`getDb load failed: ${failed.error.message}`);

  return {
    users: (users.data ?? []) as User[],
    categories: (categories.data ?? []) as Category[],
    leagues: (leagues.data ?? []) as League[],
    league_categories: (leagueCategories.data ?? []) as LeagueCategory[],
    league_members: (leagueMembers.data ?? []) as LeagueMember[],
    questions: (questions.data ?? []) as Question[],
    votes: (votes.data ?? []) as Vote[],
    market_bets: (marketBets.data ?? []) as MarketBet[],
    question_likes: (questionLikes.error ? [] : (questionLikes.data ?? [])) as QuestionLike[],
    market_trades: (marketTrades.error ? [] : (marketTrades.data ?? [])) as MarketTrade[],
    opinion_posts: (opinionPosts.error ? [] : (opinionPosts.data ?? [])) as OpinionPost[],
    opinion_post_likes: (opinionPostLikes.error ? [] : (opinionPostLikes.data ?? [])) as OpinionPostLike[],
    question_comments: (questionComments.error ? [] : (questionComments.data ?? [])) as QuestionComment[],
    push_subscriptions: (pushSubscriptions.error ? [] : (pushSubscriptions.data ?? [])) as PushSubscription[],
  };
});

export function genId(): string {
  return crypto.randomUUID();
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars

export async function genInviteCode(): Promise<string> {
  const db = await getDb();
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]; // CSPRNG — codes gate private leagues
    }
    if (!db.leagues.some((l) => l.invite_code === code)) return code;
  }
  // Astronomically unlikely fallback.
  return crypto.randomUUID().slice(0, 6).toUpperCase();
}
