import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  getPublicLeagues, getLeagueMembers, getLeagueCategories,
  getOpenQuestionsForLeague, isMember, getUserLeagues, leaderboard, playerCardStats,
} from "@/lib/data";
import type { PlayerCardStats } from "@/lib/data";
import { joinPublicLeagueAction, joinByCodeAction } from "@/app/actions";
import { AppShell } from "@/components/AppShell";
import { Tabs } from "@/components/Tabs";
import { CategoryChip } from "@/components/CategoryChip";
import { Leaderboard } from "@/components/Leaderboard";
import { Avatar } from "@/components/Avatar";
import { EmptyState } from "@/components/EmptyState";
import { SubmitButton } from "@/components/SubmitButton";
import { IconUsers, IconPlus, IconCheck, IconLink } from "@/components/icons";

// "הצטרף" — the join screen, split into two focused sub-tabs:
//   • ליגות פרטיות — create your own or join a friend's by invite code.
//   • ליגות ציבוריות — discover the open leagues, each with its live table.
export const dynamic = "force-dynamic";

export default async function ExplorePage({ searchParams }: { searchParams: { codeerr?: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const leagues = await getPublicLeagues();
  const myLeagues = await getUserLeagues(user!.id);
  const myPrivate = myLeagues.filter((l) => !l.is_public);

  // Member counts for the player's own private leagues (quick-access cards).
  const privateCounts: Record<string, number> = {};
  await Promise.all(
    myPrivate.map(async (l) => { privateCounts[l.id] = (await getLeagueMembers(l.id)).length; }),
  );

  // Resolve everything each public-league card needs up front (one snapshot).
  const views = await Promise.all(leagues.map(async (l) => {
    const [members, cats, open, member, rows] = await Promise.all([
      getLeagueMembers(l.id),
      getLeagueCategories(l.id),
      getOpenQuestionsForLeague(l.id),
      isMember(l.id, user!.id),
      leaderboard(l.id),
    ]);
    const statsMap: Record<string, PlayerCardStats> = {};
    const statsList = await Promise.all(rows.map((r) => playerCardStats(r.user.id)));
    statsList.forEach((s) => { if (s) statsMap[s.id] = s; });
    const lbRows = rows.map((r) => ({
      userId: r.user.id, rank: r.rank, name: r.user.display_name, color: r.user.avatar_color,
      icon: r.user.avatar_icon, points: r.points, accuracy: r.accuracy, level: r.level, prevRank: r.prevRank,
    }));
    return { league: l, members, cats, openCount: open.length, member, lbRows, statsMap };
  }));

  // --- ליגות פרטיות -------------------------------------------------------
  const privateContent = (
    <div className="flex flex-col gap-6">
      {/* The two ways into a private league — side by side on desktop. */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
        {/* Create */}
        <section className="card relative flex flex-col overflow-hidden p-5 lg:p-6">
          <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-40 w-40 rounded-full bg-brand/10 blur-2xl" />
          <div className="relative flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-brand">
              <IconUsers className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold leading-tight">ליגה פרטית עם החבר׳ה</h2>
              <p className="mt-1 text-sm text-muted">
                ליגה סגורה שרק מי שהזמנתם רואה. פותחים ליגה, שולחים קוד בוואטסאפ — ומתחילים להתחרות.
              </p>
            </div>
          </div>
          <Link href="/create" className="btn-brand btn-lg mt-4 w-full lg:mt-auto">
            <IconPlus className="h-5 w-5" /> פתחו ליגה פרטית חדשה
          </Link>
        </section>

        {/* Join by code */}
        <section className="card flex flex-col gap-3 p-5 lg:p-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/15 text-brand">
              <IconLink className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-extrabold leading-tight">יש לכם קוד הזמנה?</h2>
              <p className="text-xs text-muted">הקלידו את הקוד שקיבלתם מחבר כדי להיכנס לליגה הפרטית שלו</p>
            </div>
          </div>
          <form action={joinByCodeAction} className="flex flex-col gap-2 sm:flex-row lg:mt-auto">
            <input
              name="code"
              required
              maxLength={6}
              autoComplete="off"
              placeholder="הקוד שלך"
              className="input flex-1 text-center text-lg font-extrabold uppercase tracking-[0.35em] placeholder:tracking-normal placeholder:font-normal"
            />
            <SubmitButton className="btn-brand shrink-0 sm:px-8" pendingText="מצטרף…">הצטרף לליגה</SubmitButton>
          </form>
          {searchParams.codeerr && (
            <p className="text-sm font-bold text-wrong">לא נמצאה ליגה עם הקוד הזה — בדקו את הקוד ונסו שוב.</p>
          )}
        </section>
      </div>

      {/* The player's own private leagues */}
      <section>
        <h2 className="section-title mb-3">הליגות הפרטיות שלי</h2>
        {myPrivate.length === 0 ? (
          <div className="card p-5 text-center text-sm text-muted">
            עוד אין לכם ליגות פרטיות — פתחו אחת למעלה, או הצטרפו לאחת עם קוד הזמנה.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {myPrivate.map((l) => (
              <Link
                key={l.id}
                href={`/league/${l.id}`}
                className="card card-hover flex items-center justify-between gap-2 p-4"
              >
                <span className="truncate font-extrabold"><bdi>{l.name}</bdi></span>
                <span className="chip shrink-0">
                  <IconUsers className="h-3.5 w-3.5" /> {privateCounts[l.id] ?? 0}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );

  // --- ליגות ציבוריות -----------------------------------------------------
  const publicContent = (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        ליגות פתוחות לכולם — הצטרפו בלחיצה אחת והתחילו לנחש מול שחקנים מכל הארץ.
      </p>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        {views.length === 0 && (
          <div className="card lg:col-span-2">
            <EmptyState
              emoji="🧭"
              mascot="point"
              title="אין ליגות ציבוריות כרגע"
              subtitle="בינתיים תוכלו לפתוח ליגה פרטית משלכם ולהזמין את החבר׳ה."
              cta={{ href: "/create", label: "פתחו ליגה" }}
            />
          </div>
        )}

        {views.map(({ league: l, members, cats, openCount, member, lbRows, statsMap }) => (
          <div key={l.id} className="flex flex-col gap-3">
            <div className="card flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xl font-extrabold">{l.name}</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {cats.map((c) => <CategoryChip key={c.id} name={c.name_he} categoryId={c.id} color={c.color} />)}
                  </div>
                </div>
                <span className="chip shrink-0">
                  <IconUsers className="h-3.5 w-3.5" /> {members.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex flex-row-reverse">
                  {members.slice(0, 5).map((m, i) => (
                    <span key={m.id} className={i > 0 ? "-mr-2" : ""} style={{ zIndex: 5 - i }}>
                      <span className="block rounded-full ring-2 ring-surface">
                        <Avatar name={m.display_name} color={m.avatar_color} icon={m.avatar_icon} size={26} />
                      </span>
                    </span>
                  ))}
                </div>
                <span className="text-xs font-semibold text-muted">
                  {openCount > 0 ? `${openCount} שאלות פתוחות עכשיו` : "אין שאלות פתוחות כרגע"}
                </span>
              </div>

              {member ? (
                <Link href={`/today?league=${l.id}`} className="btn-ghost w-full">
                  <IconCheck className="h-4 w-4 text-correct" /> חבר — פתח את הליגה
                </Link>
              ) : (
                <form action={joinPublicLeagueAction}>
                  <input type="hidden" name="leagueId" value={l.id} />
                  <SubmitButton className="btn-brand w-full" pendingText="מצטרף…">הצטרף לליגה</SubmitButton>
                </form>
              )}
            </div>

            <Leaderboard
              rows={lbRows}
              meId={user!.id}
              stats={statsMap}
              title={l.name}
            />
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <AppShell
      leagueId={myLeagues[0]?.id}
      leagues={myLeagues.map((l) => ({ id: l.id, name: l.name }))}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <header className="sticky top-0 z-30 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md lg:px-6">
        <h1 className="text-lg font-extrabold">הצטרפו לליגה</h1>
        <p className="text-xs text-muted">פתחו ליגה פרטית והזמינו חברים, או הצטרפו לאחת הליגות הציבוריות</p>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 lg:max-w-6xl lg:p-6">
        <Tabs
          tabs={[
            { label: "🔒 ליגות פרטיות", content: privateContent },
            { label: "🌐 ליגות ציבוריות", content: publicContent },
          ]}
        />
      </main>
    </AppShell>
  );
}
