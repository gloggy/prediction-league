import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  getUserLeagues, getLeague, isMember, getOpenQuestionsForLeague, getUserVote,
  newResultsForUser, categoryMap, getLeagueMembers,
  getRankMovement, questionStats, getPublicLeagues, leaderboard,
  questionVoteCount, questionVoteDistribution, pendingResultsForUser,
  getOpenOpinionQuestions, userXp, leagueOpinionPosts, effectiveStreak, isStreakFreezePending,
} from "@/lib/data";
import { MIN_LEAGUE_SIZE } from "@/lib/constants";
import { LeagueSwitcher } from "@/components/LeagueSwitcher";
import { LevelBadge } from "@/components/LevelBadge";
import { QuestionHorizons } from "@/components/QuestionHorizons";
import { EmptyState } from "@/components/EmptyState";
import { ResultReveal } from "@/components/ResultReveal";
import { StreakCelebration } from "@/components/StreakCelebration";
import { AppShell } from "@/components/AppShell";
import { Banned } from "@/components/Banned";
import { NotificationOptIn } from "@/components/NotificationOptIn";
import { InviteButton } from "@/components/InviteButton";
import { IconCompass } from "@/components/icons";

// Screen 1 — "שאלות": the daily action. Pick a league at the top and answer its
// open questions right here. A teaser card up top leads to the league's
// "מה הדיבור?" tab (opinion polls + the wall), which lives on the league page.
export const dynamic = "force-dynamic";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: { league?: string; se?: string; sn?: string; sm?: string; sf?: string; voteerr?: string };
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) return <Banned />;

  const leagues = await getUserLeagues(user!.id);
  if (leagues.length === 0) redirect("/create?first=1");

  // Default to the league last looked at (remembered in a cookie by the
  // middleware), so returning to the hub reopens where you were; explicit
  // ?league= still wins. Membership is re-validated, so a stale cookie is safe.
  const wanted = searchParams.league ?? cookies().get("amarti_last_league")?.value;
  const league =
    (wanted && (await isMember(wanted, user!.id)) ? await getLeague(wanted) : undefined) || leagues[0];

  const streak = effectiveStreak(user!); // live streak — shows 0 the moment the daily window is missed
  const freezePending = isStreakFreezePending(user!); // a freeze is keeping it alive — answer today to lock it in
  const streakEvent = searchParams.se as "inc" | "freeze" | "reset" | undefined;
  const memberCount = (await getLeagueMembers(league.id)).length;
  const xp = await userXp(user!.id);
  const cats = await categoryMap();

  // The selected league's open questions — answered right here.
  const questions = await getOpenQuestionsForLeague(league.id);
  const qVotes = await Promise.all(questions.map((q) => getUserVote(user!.id, q.id, league.id)));
  const qCounts = await Promise.all(questions.map((q) => questionVoteCount(q.id, league.id)));
  const qDists = await Promise.all(questions.map((q) => questionVoteDistribution(q.id)));
  const qItems = questions.map((q, i) => ({ q, vote: qVotes[i], count: qCounts[i], dist: qDists[i] }));
  const unvoted = qItems.filter((x) => !x.vote).length;

  // Questions you answered that closed but aren't resolved yet.
  const pending = await pendingResultsForUser(user!.id, league.id);

  // Teaser numbers for the "מה הדיבור?" card (the content itself lives on the
  // league page's tab).
  const talkPolls = (await getOpenOpinionQuestions(league.id, 3)).length;
  const talkPosts = (await leagueOpinionPosts(league.id, user!.id)).total;

  // Your standing — the chase mechanic: who's right above you and how far. The
  // card links to the league table.
  const lbRows = await leaderboard(league.id);
  const myRow = lbRows.find((r) => r.user.id === user!.id);
  const above = myRow && myRow.rank > 1 ? lbRows.find((r) => r.rank === myRow.rank - 1) : undefined;
  const gapAbove = above && myRow ? Math.max(1, above.points - myRow.points) : 0;
  const leader = lbRows.find((r) => r.rank === 1); // who's on top — gives the gap perspective
  const rankEmoji = myRow?.rank === 1 ? "👑" : myRow?.rank === 2 ? "🥈" : myRow?.rank === 3 ? "🥉" : "🏆";

  // Personal, time-of-day greeting (Israel time) — the small touch that makes
  // opening the app feel like it knows you.
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jerusalem" }).format(new Date()),
  );
  const greeting = hour < 5 ? "לילה טוב" : hour < 12 ? "בוקר טוב" : hour < 17 ? "צהריים טובים" : hour < 22 ? "ערב טוב" : "לילה טוב";
  const firstName = user!.display_name.trim().split(/\s+/)[0];
  const dateHe = new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jerusalem" }).format(new Date());

  const rawResults = await newResultsForUser(user!.id, league.id);
  const results = await Promise.all(rawResults.map(async (r) => {
    const stats = await questionStats(r.question.id, league.id);
    const pick = r.question.options.find((o) => o.id === r.vote.option_id)?.text_he ?? "";
    return {
      voteId: r.vote.id,
      result: (r.isCorrect ? "correct" : "wrong") as "correct" | "wrong",
      questionText: r.question.text_he,
      pickText: pick,
      correct: stats.correct,
      total: stats.total,
    };
  }));
  const movement = await getRankMovement(league.id, user!.id);

  // Public leagues the user can still discover and join (for the growth nudge).
  const publicLeagues = await getPublicLeagues();
  const publicMembership = await Promise.all(publicLeagues.map((l) => isMember(l.id, user!.id)));
  const joinablePublic = publicLeagues.filter((_, i) => !publicMembership[i]);

  // Once every daily question is answered, the natural next stop is the social
  // side — so we promote this card up under the completion meter (doneSlot);
  // otherwise it sits lower in the page.
  const allAnswered = qItems.length > 0 && unvoted === 0;
  const talkCard = (
    <Link
      href={`/league/${league.id}?qtab=1`}
      className="card card-hover relative flex items-center gap-3 overflow-hidden border border-info/25 p-4"
    >
      <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-info/15 blur-2xl" />
      <span className="relative text-2xl" aria-hidden>📣</span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold leading-tight">מה הדיבור ב<bdi>{league.name}</bdi>?</span>
        <span className="mt-0.5 block text-xs text-muted">
          {talkPolls > 0 || talkPosts > 0
            ? [talkPolls > 0 ? `${talkPolls} סקרים פתוחים` : "", talkPosts > 0 ? `${talkPosts} הודעות על הקיר` : ""].filter(Boolean).join(" · ")
            : "סקרי דעת קהל וקיר הדעות של הליגה"}
        </span>
      </span>
      <span className="relative shrink-0 rounded-full bg-info/15 px-3 py-1.5 text-xs font-extrabold text-info">לדיבור ›</span>
    </Link>
  );

  return (
    <AppShell
      leagueId={league.id}
      leagues={leagues.map((l) => ({ id: l.id, name: l.name }))}
      currentLeagueId={league.id}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md lg:rounded-b-card lg:px-6">
        <LeagueSwitcher leagues={leagues} currentId={league.id} />
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/profile" title={`רמה ${xp.level} · ${xp.title}`} className="shrink-0">
            <LevelBadge level={xp.level} />
          </Link>
          {streak > 0 && (
            <span className="relative shrink-0">
              <span
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-b from-brand/25 to-brand/10 px-2.5 py-1 text-sm font-extrabold leading-none tabular-nums text-brand shadow-[inset_0_1px_0_rgb(255_255_255/.1)] ${
                  streakEvent === "inc" ? "animate-streak-pulse" : ""
                }`}
                title="ימים ברצף"
              >
                🔥 {streak}
              </span>
              {streakEvent === "inc" && (
                <span className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 animate-float-up text-xs font-extrabold text-brand">+1</span>
              )}
            </span>
          )}
        </div>
      </header>

      {results.length > 0 && (
        <ResultReveal
          items={results}
          userName={user!.display_name}
          inviteCode={league.invite_code}
          leagueName={league.name}
          streak={streak}
          movement={movement}
        />
      )}

      {/* Result reveal wins when both want the screen (it already shows the
          streak) — otherwise the milestone takeover would sit on top of it and
          block the share button. */}
      {streakEvent && results.length === 0 && (
        <StreakCelebration
          kind={streakEvent}
          streak={Number(searchParams.sn ?? streak)}
          milestone={searchParams.sm === "1"}
          freezesRemaining={Number(searchParams.sf ?? 0)}
          inviteCode={league.invite_code}
          leagueName={league.name}
        />
      )}

      <main className="flex flex-col gap-5 p-4 lg:p-6">
        <div className="animate-fade-up">
          <h1 className="text-xl font-extrabold tracking-tight lg:text-2xl">
            {greeting}, <bdi>{firstName}</bdi> 👋
          </h1>
          <p className="mt-0.5 text-xs font-semibold text-faint">{dateHe}</p>
        </div>

        {/* Streak is frozen, not lost — convert the scariest moment into a hook. */}
        {freezePending && (
          <div className="animate-pop-in rounded-card border border-info/30 bg-info/10 p-3 text-center text-sm font-bold text-info">
            ❄️ הרצף שלך ({streak}) מוקפא — ענו על שאלה אחת היום כדי להציל אותו!
          </div>
        )}

        {/* Opt-in for the once-a-day reminder (self-hides if unsupported/done). */}
        <NotificationOptIn />

        {searchParams.voteerr && (
          <div className="animate-pop-in rounded-card border border-wrong/30 bg-wrong/10 p-3 text-center text-sm font-bold text-wrong">
            {searchParams.voteerr === "dup"
              ? "כבר ענית על השאלה הזו — הניחוש נעול ✓"
              : searchParams.voteerr === "closed"
              ? "השאלה כבר נסגרה — קדימה לשאלה הבאה!"
              : "ההצבעה לא נקלטה — נסו שוב."}
          </div>
        )}

        {/* The daily action, front and center: the league's open questions,
            grouped by horizon (להיום / השבוע / טווח ארוך), unanswered first. */}
        <section>
          <h2 className="section-title mb-3">🎯 השאלות של <bdi>{league.name}</bdi></h2>
          {qItems.length === 0 ? (
            <div className="card p-2">
              <EmptyState
                emoji="🎯"
                mascot="think"
                title="אין שאלות פתוחות כרגע"
                subtitle="בינתיים — הציצו בטבלת הליגה או הצביעו ב'מה הדיבור' 💬, ושאלה חדשה כבר בדרך."
              />
            </div>
          ) : (
            <QuestionHorizons items={qItems} cats={cats} leagueId={league.id} memberCount={memberCount} doneSlot={talkCard} streak={streak} />
          )}
        </section>

        {/* Questions you answered that closed but aren't resolved yet. */}
        {pending.length > 0 && (
          <section className="card overflow-hidden">
            <div className="card-head border-b border-line/70 px-4 py-3">⏳ ממתינות להכרעה</div>
            <div className="divide-y divide-line">
              {pending.map((p) => (
                <div key={p.question.id} className="px-4 py-3">
                  <p className="line-clamp-2 text-sm font-semibold">{p.question.text_he}</p>
                  <p className="mt-0.5 text-xs text-muted">ניחשת: <bdi className="font-bold text-fg">{p.pickText}</bdi></p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* After the daily action: where you stand (the chase mechanic) + a jump
            to the table. The chase line keeps the daily answering sticky. */}
        {myRow && (
          <Link
            href={`/league/${league.id}`}
            className="card card-hover relative flex items-center gap-3 overflow-hidden border border-brand/25 p-4"
          >
            <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-brand/15 blur-2xl" />
            <span className="relative text-2xl" aria-hidden>{rankEmoji}</span>
            <span className="relative min-w-0 flex-1">
              <span className="block text-[15px] font-extrabold leading-tight">
                המקום שלך: {myRow.rank} מתוך {lbRows.length}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {myRow.rank === 1 ? (
                  <>אתם בפסגה — כל ניחוש נכון שומר עליה 👑</>
                ) : above ? (
                  <>
                    עוד <span className="font-extrabold text-brand">{gapAbove} נק׳</span> ועוקפים את <bdi className="font-bold text-fg">{above.user.display_name}</bdi> 🎯
                    {leader && above.user.id !== leader.user.id && (
                      <span className="text-faint"> · בראש <bdi>{leader.user.display_name}</bdi> ({leader.points})</span>
                    )}
                  </>
                ) : (
                  <>{myRow.points} נק׳ — כל ניחוש נכון מקפיץ אתכם</>
                )}
              </span>
            </span>
            <span className="relative shrink-0 rounded-full bg-brand/15 px-3 py-1.5 text-xs font-extrabold text-brand">לטבלה ›</span>
          </Link>
        )}

        {/* Invite friends right where it stings — straight under your standing in
            a too-small league ("1 of 3"). The WhatsApp / copy-link action is
            inline, so this IS the invite, not a hop to the league page. */}
        {memberCount < MIN_LEAGUE_SIZE && (
          <div className="card relative overflow-hidden border border-brand/25 p-4">
            <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-brand/15 blur-2xl" />
            <div className="relative mb-3 flex items-center gap-2.5">
              <span className="text-2xl" aria-hidden>🏆</span>
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold leading-tight">הזמינו עוד {MIN_LEAGUE_SIZE - memberCount} חברים</p>
                <p className="mt-0.5 text-xs text-muted">יותר יריבים — יותר כיף לנצח</p>
              </div>
            </div>
            <div className="relative">
              <InviteButton inviteCode={league.invite_code} leagueName={league.name} />
            </div>
          </div>
        )}

        {/* The doorway to the league's social side. When everything's answered
            it's promoted up under the completion meter (doneSlot), so here it
            only shows while questions remain (or there are none to begin with). */}
        {!allAnswered && talkCard}

        {/* Discovery footer — once you're all caught up, point you at more
            leagues to play (kept out of the way until the daily questions are done). */}
        {unvoted === 0 && joinablePublic.length > 0 && (
          <Link
            href="/explore"
            className="flex items-center justify-between gap-2 rounded-card border border-line bg-surface p-3 text-sm font-bold text-fg card-hover"
          >
            <span className="flex items-center gap-2">
              <IconCompass className="h-5 w-5 text-brand" />
              גלו עוד ליגות ציבוריות — {joinablePublic.map((l) => l.name).join(" · ")}
            </span>
            <span className="text-muted">›</span>
          </Link>
        )}
      </main>
    </AppShell>
  );
}
