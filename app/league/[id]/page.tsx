import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  getLeague, isMember, leaderboard, weeklyLeaderboard, getLeagueCategories, leagueHasVotes, getCategories,
  getRankMovement, weeklyChampion, getUserLeagues, playerCardStats, leagueTrend,
  questionVoteDistribution, categoryMap,
  getOpinionQuestionsGrouped, getUserVoteAny, leagueOpinionPosts,
} from "@/lib/data";
import type { PlayerCardStats } from "@/lib/data";
import { LeagueTrendChart } from "@/components/LeagueTrendChart";
import { LeagueTabs } from "@/components/LeagueTabs";
import { OpinionPollGroup } from "@/components/OpinionPollGroup";
import { OpinionWall } from "@/components/OpinionWall";
import { AddOpinionPoll } from "@/components/AddOpinionPoll";
import { updateLeagueAction } from "@/app/actions";
import { CategoryChip } from "@/components/CategoryChip";
import { InviteButton } from "@/components/InviteButton";
import { ChampionBanner } from "@/components/ChampionBanner";
import { CategoryPicker } from "@/components/CategoryPicker";
import { LeagueSwitcher } from "@/components/LeagueSwitcher";
import { Leaderboard } from "@/components/Leaderboard";
import { Podium } from "@/components/Podium";
import { LeaguePresence } from "@/components/LeaguePresence";
import { LevelBadge } from "@/components/LevelBadge";
import { StatPill } from "@/components/StatPill";
import { Avatar } from "@/components/Avatar";
import { Mascot } from "@/components/Mascot";
import { ReportButton } from "@/components/ReportButton";
import { AppShell } from "@/components/AppShell";
import { Banned } from "@/components/Banned";
import { IconSettings, IconPlus } from "@/components/icons";

// Screen 2 — the social surface. Leaderboard + invite. The leaderboard is the
// comment section; WhatsApp is everything else.
export const dynamic = "force-dynamic";

export default async function LeaguePage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { created?: string; settings?: string; caterr?: string; qtab?: string; se?: string; sn?: string; sm?: string; sf?: string; voteerr?: string };
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) return <Banned />;

  const league = await getLeague(params.id);
  if (!league || !(await isMember(league.id, user!.id))) redirect("/today");

  const leagues = await getUserLeagues(user!.id);
  const rows = await leaderboard(league.id);
  const toLbRow = (r: Awaited<ReturnType<typeof leaderboard>>[number]) => ({
    userId: r.user.id, rank: r.rank, name: r.user.display_name, color: r.user.avatar_color,
    icon: r.user.avatar_icon, points: r.points, accuracy: r.accuracy, level: r.level, prevRank: r.prevRank,
  });
  const lbRows = rows.map(toLbRow);
  const weeklyRows = (await weeklyLeaderboard(league.id)).map(toLbRow);
  // League-wide stats (aggregated across members).
  const totalCorrect = rows.reduce((s, r) => s + r.correct, 0);
  const totalResolved = rows.reduce((s, r) => s + r.total, 0);
  const leagueAccuracy = totalResolved ? Math.round((totalCorrect / totalResolved) * 100) : 0;
  const sharpest = rows.filter((r) => r.total >= 3).sort((a, b) => b.accuracy - a.accuracy)[0] ?? null;
  const statsMap: Record<string, PlayerCardStats> = {};
  const statsList = await Promise.all(rows.map((r) => playerCardStats(r.user.id)));
  statsList.forEach((s) => { if (s) statsMap[s.id] = s; });
  const movement = await getRankMovement(league.id, user!.id);
  const trend = await leagueTrend(league.id);
  const champion = await weeklyChampion(league.id);
  const cats = await getLeagueCategories(league.id);
  const isCreator = league.creator_id === user!.id;
  const locked = await leagueHasVotes(league.id);
  const showSettings = searchParams.settings === "1";
  const allCategories = isCreator && showSettings ? await getCategories() : [];

  // "מה הדיבור?" — the league's opinion polls + the free-text wall. This tab
  // took the old שאלות slot; the daily questions now live on /today.
  const memberCount = rows.length;
  const catMap = await categoryMap();
  // The manager's poll picker is scoped to the LEAGUE's OWN categories, so a
  // sports league suggests sports topics (falls back to all active categories
  // only if the league somehow has none). Default tag = the league's "כללי" if
  // it picked it, else its first category — never an off-league default.
  const activeCats = [...catMap.values()].filter((c) => c.active !== false);
  const leaguePickCats = cats.filter((c) => c.active !== false);
  const pickerCats = leaguePickCats.length > 0 ? leaguePickCats : activeCats;
  const catOptions = [...pickerCats]
    .sort((a, b) => (b.slug === "general" ? 1 : 0) - (a.slug === "general" ? 1 : 0) || a.name_he.localeCompare(b.name_he, "he"))
    .map((c) => ({ id: c.id, name: c.name_he, slug: c.slug }));
  const defaultCatId = pickerCats.find((c) => c.slug === "general")?.id ?? catOptions[0]?.id;
  // Opinion polls split into the league's own ("from users") and the global
  // defaults scoped to the league's chosen categories ("general"); wall below.
  const opinionGroups = await getOpinionQuestionsGrouped(league.id, 3);
  const allOpinion = [...opinionGroups.fromUsers, ...opinionGroups.general];
  const opinionVotes = await Promise.all(allOpinion.map((q) => getUserVoteAny(user!.id, q.id)));
  const opinionDists = await Promise.all(allOpinion.map((q) => questionVoteDistribution(q.id)));
  const byOpinionId = new Map(allOpinion.map((q, i) => [q.id, { q, vote: opinionVotes[i], dist: opinionDists[i] }]));
  const userPollItems = opinionGroups.fromUsers.map((q) => byOpinionId.get(q.id)!);
  const generalPollItems = opinionGroups.general.map((q) => byOpinionId.get(q.id)!);
  const opinionCount = allOpinion.length;
  const wall = await leagueOpinionPosts(league.id, user!.id);
  // Open the "מה הדיבור" tab when linked (?qtab=1 — the /today teaser card and
  // poll votes returning here both use it).
  const initialTab = searchParams.qtab === "1" ? 1 : 0;

  return (
    <AppShell
      leagueId={league.id}
      leagues={leagues}
      currentLeagueId={league.id}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md">
        <LeagueSwitcher leagues={leagues} currentId={league.id} mode="league" />
        <LeaguePresence
          leagueId={league.id}
          me={{ id: user!.id, name: user!.display_name, color: user!.avatar_color, icon: user!.avatar_icon }}
        />
        {isCreator ? (
          <Link
            href={showSettings ? `/league/${league.id}` : `/league/${league.id}?settings=1`}
            className="flex items-center gap-1 text-sm font-bold text-muted hover:text-fg"
          >
            {showSettings ? "סגור" : <IconSettings className="h-5 w-5" />}
          </Link>
        ) : (
          <span className="w-8" />
        )}
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-4 lg:max-w-5xl lg:p-6">
        {searchParams.created === "1" && (
          <div className="card animate-pop-in border-brand/30 bg-brand/10 p-4 text-center">
            <p className="font-extrabold text-brand">הליגה נוצרה! 🎉</p>
            <p className="mt-1 text-sm text-muted">שלחו את הקישור לחבר׳ה כדי שיצטרפו.</p>
          </div>
        )}

        {isCreator && showSettings && (
          <form action={updateLeagueAction} className="card flex flex-col gap-4 p-4">
            <h2 className="font-extrabold">הגדרות ליגה ⚙️</h2>
            <input type="hidden" name="leagueId" value={league.id} />
            <div>
              <label className="label">שם הליגה</label>
              <input className="input" name="name" defaultValue={league.name} maxLength={32} />
            </div>
            <div>
              <label className="label">קטגוריות (3–6)</label>
              <CategoryPicker categories={allCategories} initial={cats.map((c) => c.id)} disabled={locked} />
              {searchParams.caterr && !locked && (
                <p className="mt-2 text-sm text-wrong">בחרו בין 3 ל-6 קטגוריות.</p>
              )}
              {locked && (
                <p className="mt-2 text-sm text-wrong">לא ניתן לשנות קטגוריות אחרי שכבר הצביעו בליגה.</p>
              )}
            </div>
            <button className="btn-brand w-full" type="submit">שמור</button>
          </form>
        )}

        <LeagueTabs
          initial={initialTab}
          table={
            <div className="flex flex-col gap-5">
              {movement && movement.delta !== 0 && (
                <div
                  className={`animate-pop-in rounded-card border p-3 text-center font-extrabold ${
                    movement.delta > 0
                      ? "border-correct/30 bg-correct/10 text-correct"
                      : "border-wrong/30 bg-wrong/10 text-wrong"
                  }`}
                >
                  {movement.delta > 0
                    ? `⬆ עלית למקום ${movement.current}${movement.overtook ? ` — עקפת את ${movement.overtook}!` : "!"}`
                    : `⬇ ירדת למקום ${movement.current} — זמן לחזור למשחק!`}
                </div>
              )}

              <Leaderboard title="🗓️ טבלת השבוע" rows={weeklyRows} meId={user!.id} stats={statsMap} />
              <Podium rows={lbRows} meId={user!.id} />
              <Leaderboard title="🏆 טבלת כל הזמנים" rows={lbRows} meId={user!.id} stats={statsMap} />

              {/* Invite — a punchy branded card: hook + code chip + actions. */}
              <div className="card relative flex flex-col gap-3 overflow-hidden border border-brand/25 p-4 lg:p-5">
                <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-brand/15 blur-2xl" />
                <div className="relative flex items-center gap-3">
                  <Mascot pose="wave" size={54} fallbackEmoji="📣" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-extrabold leading-tight">כיף יותר עם עוד חבר׳ה 🎉</p>
                    <p className="mt-0.5 text-xs text-muted">הזמינו בלחיצה — מצטרפים בכניסה מהירה עם גוגל.</p>
                  </div>
                  <span className="shrink-0 self-start rounded-lg bg-surface-2 px-2 py-1 text-center" title="קוד הזמנה">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-faint">קוד</span>
                    <span className="block text-sm font-extrabold tracking-[0.15em] text-brand">{league.invite_code}</span>
                  </span>
                </div>
                <div className="relative">
                  <InviteButton inviteCode={league.invite_code} leagueName={league.name} />
                </div>
              </div>
            </div>
          }
          talk={
            <div className="flex flex-col gap-5">
              {searchParams.voteerr && (
                <div className="animate-pop-in rounded-card border border-wrong/30 bg-wrong/10 p-3 text-center text-sm font-bold text-wrong">
                  {searchParams.voteerr === "dup"
                    ? "כבר הצבעת בסקר הזה ✓"
                    : searchParams.voteerr === "closed"
                    ? "הסקר כבר נסגר."
                    : "ההצבעה לא נקלטה — נסו שוב."}
                </div>
              )}

              {/* The league's opinion polls — split into the league's own
                  ("מהחברים") and the category-scoped global defaults ("כלליות"). */}
              {(opinionCount > 0 || isCreator) && (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="section-title">💬 דעת קהל</h2>
                    <div className="flex items-center gap-2">
                      {isCreator && <AddOpinionPoll leagueId={league.id} categories={catOptions} defaultCategoryId={defaultCatId} />}
                      <span className="text-xs font-semibold text-muted">לא נספר לדירוג</span>
                    </div>
                  </div>
                  {opinionCount > 0 ? (
                    <div className="flex flex-col gap-5">
                      <OpinionPollGroup
                        title="✍️ מהחברים בליגה"
                        items={userPollItems}
                        leagueId={league.id}
                        memberCount={memberCount}
                        catMap={catMap}
                        isCreator={isCreator}
                      />
                      <OpinionPollGroup
                        title="🌐 שאלות כלליות"
                        hint="לפי הקטגוריות של הליגה"
                        items={generalPollItems}
                        leagueId={league.id}
                        memberCount={memberCount}
                        catMap={catMap}
                        isCreator={isCreator}
                      />
                    </div>
                  ) : (
                    <div className="card p-5 text-center text-sm text-muted">
                      אין כרגע שאלות דעת קהל לליגה — הוסיפו אחת כדי לשמוע מה כולם חושבים 👆
                    </div>
                  )}
                </section>
              )}

              {/* The free-text opinion wall. */}
              <OpinionWall leagueId={league.id} top={wall.top} rest={wall.rest} />
            </div>
          }
          details={
            <div className="flex flex-col gap-5">
              {champion && (
                <ChampionBanner
                  leagueId={league.id}
                  name={champion.user.display_name}
                  points={champion.points}
                  period={champion.period}
                  inviteCode={league.invite_code}
                  leagueName={league.name}
                />
              )}

              <div>
                <div className="grid grid-cols-3 gap-3">
                  <StatPill value={`${leagueAccuracy}%`} label="דיוק הליגה" accent="text-brand" />
                  <StatPill value={totalResolved} label="ניחושים שהוכרעו" />
                  <StatPill value={rows.length} label="חברים" />
                </div>
                {sharpest && (
                  <p className="mt-2 text-center text-xs text-muted">
                    🎯 הכי מדויק/ת: <span className="font-bold text-fg"><bdi>{sharpest.user.display_name}</bdi></span> ({sharpest.accuracy}%)
                  </p>
                )}
              </div>

              {/* לאורך זמן — the leadership trend, now part of פירוט הליגה. */}
              {rows.length >= 2 && trend.hasData ? (
                <LeagueTrendChart labels={trend.labels} series={trend.series} days={trend.labels.length} />
              ) : (
                <section className="card p-5">
                  <h2 className="card-head mb-1">📈 מירוץ ההובלה</h2>
                  <p className="text-sm text-muted">
                    {rows.length < 2
                      ? "צריך לפחות 2 חברים בליגה כדי לראות את מירוץ ההובלה."
                      : "הגרף יתחיל להיבנות אחרי שהשאלות הראשונות יוכרעו — כל הכרעה מקפיצה את הקו של מי שצדק."}
                  </p>
                </section>
              )}

              <div className="card p-4">
                <p className="eyebrow mb-2">קטגוריות</p>
                <div className="flex flex-wrap gap-2">
                  {cats.map((c) => <CategoryChip key={c.id} name={c.name_he} categoryId={c.id} color={c.color} />)}
                </div>
              </div>

              <section className="card overflow-hidden">
                <div className="card-head border-b border-line/70 px-4 py-3">חברי הליגה · {rows.length}</div>
                <div className="divide-y divide-line">
                  {rows.map((r) => {
                    const me = r.user.id === user!.id;
                    return (
                      <div key={r.user.id} className="flex items-center gap-3 px-4 py-2.5">
                        <Avatar name={r.user.display_name} color={r.user.avatar_color} icon={r.user.avatar_icon} size={32} />
                        <span className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span className="min-w-0 truncate font-bold"><bdi>{r.user.display_name}</bdi>{me && " (אתה)"}</span>
                          <LevelBadge level={r.level} />
                          {r.user.id === league.creator_id && (
                            <span className="shrink-0 rounded-full bg-brand/15 px-1.5 py-0.5 text-[10px] font-extrabold text-brand">מנהל</span>
                          )}
                        </span>
                        <span className="shrink-0 text-sm font-extrabold tabular-nums">
                          {r.points} <span className="text-xs font-normal text-muted">נק׳</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          }
        />

        <Link href="/create" className="btn-ghost w-full">
          <IconPlus className="h-4 w-4" /> צור ליגה חדשה
        </Link>

        <div className="flex justify-center pt-1">
          <ReportButton kind="league" id={league.id} label={league.name} />
        </div>
      </main>
    </AppShell>
  );
}
