"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";
import {
  createLeague, joinLeague, castVote, markResultsSeen,
  getLeague, getLeagueByCode, updateLeague, isMember, addCoins, buyShares, sellShares,
  updateUserName, updateUserBanner, updateUserAvatar, setDisplayName,
  toggleQuestionLike, submitFeedback, claimTaskRewards,
  createOpinionPost, reactToOpinion, createLeagueOpinionQuestion, cancelLeagueOpinionQuestion,
  savePushSubscription, deletePushSubscription,
  createQuestionComment, hideQuestionComment,
} from "@/lib/data";
import { INVITE_COIN_REWARD, NAME_MIN_LEN, MIN_CATEGORIES } from "@/lib/constants";

// --- Auth ------------------------------------------------------------------
// Sign-in is real Google OAuth, started from the browser (see /login). Here we
// only handle sign-out; everything else reads the current user from the session.

export async function logout() {
  const supabase = createSupabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}

// --- Onboarding (nickname → banner → league) -------------------------------

export async function welcomeNameAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const name = String(formData.get("name") ?? "").trim();
  // Keep them on the nickname step if the name is too short, instead of silently
  // advancing with no name.
  if (name.length < NAME_MIN_LEN) redirect("/welcome");
  await setDisplayName(user!.id, name);
  redirect("/welcome?step=banner");
}

export async function welcomeBannerAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await updateUserBanner(user!.id, String(formData.get("banner") ?? ""));
  await updateUserAvatar(user!.id, String(formData.get("avatar") ?? "none"));
  redirect("/welcome?step=league");
}

// --- Leagues ---------------------------------------------------------------

export async function createLeagueAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const name = String(formData.get("name") ?? "").trim();
  const cats = [...new Set(formData.getAll("cat").map((c) => Number(c)).filter((n) => Number.isInteger(n) && n > 0))];
  // A league must have a name and at least one category — otherwise it can never
  // surface a question. Enforced here (not just in the UI) so it can't be
  // bypassed by posting the form directly.
  if (name.length < 2) redirect("/create?err=name");
  if (cats.length < MIN_CATEGORIES) redirect("/create?err=cats");
  const league = await createLeague(name, cats, user!.id);
  redirect(`/league/${league.id}?created=1`);
}

export async function updateLeagueAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const leagueId = String(formData.get("leagueId") ?? "");
  const league = await getLeague(leagueId);
  if (!league || league.creator_id !== user!.id) redirect(`/league/${leagueId}`);
  const name = String(formData.get("name") ?? "").trim();
  const cats = [...new Set(formData.getAll("cat").map((c) => Number(c)).filter((n) => Number.isInteger(n) && n > 0))];
  if (cats.length < MIN_CATEGORIES) redirect(`/league/${leagueId}?settings=1&caterr=1`);
  await updateLeague(leagueId, name, cats);
  redirect(`/league/${leagueId}`);
}

/** Join via invite link. Requires sign-in (the join page sends guests to Google first). */
export async function joinAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const code = String(formData.get("code") ?? "");
  const league = await getLeagueByCode(code);
  if (!league) redirect("/");

  const wasMember = await isMember(league.id, user!.id);
  await joinLeague(league.id, user!.id);
  // Market beta: reward the league creator with coins for a new invited member.
  if (!wasMember && league.creator_id !== user!.id) {
    await addCoins(league.creator_id, INVITE_COIN_REWARD);
  }
  redirect(`/today?league=${league.id}`);
}

/** Join a PRIVATE league by typing its invite code (the /explore "join" box). */
export async function joinByCodeAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const code = String(formData.get("code") ?? "").trim();
  if (!code) redirect("/explore");
  const league = await getLeagueByCode(code);
  if (!league) redirect("/explore?codeerr=1");

  const wasMember = await isMember(league.id, user!.id);
  await joinLeague(league.id, user!.id);
  if (!wasMember && league.creator_id !== user!.id) {
    await addCoins(league.creator_id, INVITE_COIN_REWARD);
  }
  redirect(`/today?league=${league.id}`);
}

/** Join a public league straight from /explore — no invite code needed. */
export async function joinPublicLeagueAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const leagueId = String(formData.get("leagueId") ?? "");
  const league = await getLeague(leagueId);
  if (!league || !league.is_public) redirect("/explore");
  await joinLeague(league.id, user!.id);
  redirect(`/today?league=${league.id}`);
}

// --- Profile ---------------------------------------------------------------

export async function updateNameAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const name = String(formData.get("name") ?? "");
  const res = await updateUserName(user!.id, name);
  revalidatePath("/profile");
  redirect(res.ok ? "/profile?named=1" : `/profile?nameerr=${res.error ?? "1"}`);
}

export async function updateBannerAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  await updateUserBanner(user!.id, String(formData.get("banner") ?? ""));
  revalidatePath("/profile");
  redirect("/profile?edit=1");
}

export async function updateAvatarAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  await updateUserAvatar(user!.id, String(formData.get("icon") ?? ""));
  revalidatePath("/profile");
  redirect("/profile?edit=1");
}

// --- Prediction market (beta) ----------------------------------------------

/** Buy or sell shares against the LMSR market maker. */
export async function tradeAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const side = String(formData.get("side") ?? "buy");
  const questionId = String(formData.get("questionId") ?? "");
  const optionId = String(formData.get("optionId") ?? "");
  const shares = Number(formData.get("shares") ?? 0);
  const res =
    side === "sell"
      ? await sellShares(user!.id, questionId, optionId, shares)
      : await buyShares(user!.id, questionId, optionId, shares);
  revalidatePath("/market");
  redirect(res.ok ? "/market?traded=1" : `/market?tradeerr=${res.error ?? "1"}`);
}

/** Toggle a like on a שוק התחזיות question. */
export async function likeQuestionAction(questionId: string) {
  const user = await getCurrentUser();
  if (!user || user.banned) return;
  if (questionId) await toggleQuestionLike(user.id, questionId);
  revalidatePath("/market");
}

// --- Feedback / suggestions ------------------------------------------------

/** Collect צ׳קלים for completed daily/weekly tasks. */
export async function claimTasksAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const granted = await claimTaskRewards(user!.id);
  revalidatePath("/profile");
  redirect(`/profile?claimed=${granted}`);
}

export async function submitFeedbackAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) redirect("/today");
  const message = String(formData.get("message") ?? "");
  const ok = await submitFeedback(user!.id, message);
  redirect(ok ? "/feedback?sent=1" : "/feedback?err=1");
}

// A user report about a specific question or league. Stored through the same
// channel as feedback (so it shows in the admin משוב tab) with a 🚩 prefix and
// the target id, so no new table/migration is needed. Returns a result instead
// of redirecting — it's invoked from a small client modal.
export async function reportAction(
  kind: "question" | "league" | "opinion" | "comment",
  id: string,
  label: string,
  reason: string,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || user.banned) return { ok: false };
  const clean = reason.trim().slice(0, 500);
  const heads: Record<typeof kind, string> = {
    question: "🚩 דיווח על שאלה",
    league: "🚩 דיווח על ליגה",
    opinion: "🚩 דיווח על הודעה",
    comment: "🚩 דיווח על תגובה",
  };
  const msg = `${heads[kind]}: "${label.slice(0, 120)}"${clean ? ` — ${clean}` : ""} [${kind}:${id}]`;
  const ok = await submitFeedback(user.id, msg);
  return { ok };
}

// --- Opinion wall ("מה אומרים?") -------------------------------------------

/** Post a short opinion to a league's wall. Returns a result (called from the
 * client wall) — `error` is the moderation/validation reason for the UI. */
export async function postOpinionAction(
  leagueId: string,
  body: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "forbidden" };
  const res = await createOpinionPost(user.id, leagueId, body);
  if (res.ok) revalidatePath("/today");
  return res;
}

/** Toggle a like on an opinion post. */
export async function reactOpinionAction(postId: string, emoji: string): Promise<import("@/lib/data").OpinionReactResult> {
  const user = await getCurrentUser();
  if (!user || user.banned) return { reactions: [], myReaction: null, reactionCount: 0 };
  const res = await reactToOpinion(user.id, postId, emoji);
  revalidatePath("/today");
  return res;
}

/** Store this device's Web Push subscription so the daily reminder can reach it. */
export async function subscribePushAction(
  sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } },
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || user.banned) return { ok: false };
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!endpoint || !p256dh || !auth) return { ok: false };
  await savePushSubscription(user.id, { endpoint, p256dh, auth });
  return { ok: true };
}

/** Forget a device's subscription (opt-out / dead endpoint). */
export async function unsubscribePushAction(endpoint: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  if (endpoint) await deletePushSubscription(endpoint);
  return { ok: true };
}

/** League manager: create an opinion poll for their league. Returns a result. */
export async function createLeagueOpinionAction(
  leagueId: string,
  text: string,
  options: string[],
  durationDays: number,
  categoryIds?: number[],
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "forbidden" };
  const res = await createLeagueOpinionQuestion({ creatorId: user.id, leagueId, text, options, durationDays, categoryIds });
  if (res.ok) revalidatePath("/today");
  return res;
}

/** League manager: remove (cancel) one of their league's opinion polls. */
export async function deleteOpinionAction(questionId: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const res = await cancelLeagueOpinionQuestion(user.id, questionId);
  if (res.ok) revalidatePath("/today");
  return res;
}

// --- Bet comments (שוק התחזיות) --------------------------------------------

/** Post a comment on a market bet. Returns a result (called from the client). */
export async function postCommentAction(
  questionId: string,
  body: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "forbidden" };
  const res = await createQuestionComment(user.id, questionId, body);
  if (res.ok) revalidatePath(`/market/${questionId}`);
  return res;
}

/** Remove (soft-hide) a comment — the author or an admin. */
export async function hideCommentAction(
  commentId: string,
  questionId: string,
): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const res = await hideQuestionComment(user.id, commentId);
  if (res.ok) revalidatePath(`/market/${questionId}`);
  return res;
}

// --- Voting ----------------------------------------------------------------

export async function voteAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const questionId = String(formData.get("questionId") ?? "");
  const leagueId = String(formData.get("leagueId") ?? "");
  const optionId = String(formData.get("optionId") ?? "");
  const next = String(formData.get("next") ?? "");
  const result = await castVote(user!.id, questionId, leagueId, optionId);
  revalidatePath("/today");

  // Streak event + league passed via query params so the client can celebrate.
  const params = new URLSearchParams({ league: leagueId });
  if (!result.ok) params.set("voteerr", result.reason ?? "1"); // closed | generic
  const s = result.streak;
  if (s) {
    params.set("se", s.kind === "incremented" ? "inc" : s.kind === "freeze_used" ? "freeze" : "reset");
    params.set("sn", String(s.streak));
    params.set("sf", String(s.freezesRemaining));
    if (s.isMilestone) params.set("sm", "1");
  }

  // Keep the player where they are. A redirect reloads the route and snaps the
  // question carousel back to the start ("sends them to the end"); a server action
  // that only revalidates updates the answered card IN PLACE and preserves scroll,
  // so they can swipe to the next question themselves. So navigate ONLY when
  // there's something to surface — a full-screen streak celebration or an error.
  // A plain answer / change-of-mind just revalidates and stays put.
  const mustNavigate = !!s || !result.ok;
  if (next.startsWith("/league/")) {
    // Opinion polls post voteNext=/league/[id]?qtab=1.
    revalidatePath(next.split("?")[0]);
    if (!mustNavigate) return; // stay on the opinion tab, in place
    const sep = next.includes("?") ? "&" : "?";
    redirect(`${next}${sep}${params.toString()}`);
  }
  if (!mustNavigate) return; // stay on /today, scroll position intact
  redirect(`/today?${params.toString()}`);
}

// --- Results banner --------------------------------------------------------

export async function dismissResultsAction() {
  const user = await getCurrentUser();
  if (user) await markResultsSeen(user.id);
  revalidatePath("/today");
}
