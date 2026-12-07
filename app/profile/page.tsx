import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { profileDashboard, nameChangeStatus, userAchievements, userTasks, userXp } from "@/lib/data";
import { Tabs } from "@/components/Tabs";
import { BadgesGrid } from "@/components/BadgesGrid";
import { LevelCard } from "@/components/LevelCard";
import { LevelBadge } from "@/components/LevelBadge";
import { TasksView } from "@/components/TasksView";
import { RecentGuesses } from "@/components/RecentGuesses";
import { ShareButton } from "@/components/ShareButton";
import { shortDateHe } from "@/lib/time";
import { NAME_CHANGE_COOLDOWN_DAYS, NAME_MIN_LEN, NAME_MAX_LEN } from "@/lib/constants";
import { BANNERS, bannerById, DEFAULT_BANNER } from "@/lib/banners";
import { AVATAR_ICONS } from "@/lib/avatars";
import { updateNameAction, updateBannerAction, updateAvatarAction } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { AppShell } from "@/components/AppShell";
import { Banned } from "@/components/Banned";
import { EmptyState } from "@/components/EmptyState";
import { StatPill } from "@/components/StatPill";
import { CountUp } from "@/components/CountUp";
import { SubmitButton } from "@/components/SubmitButton";
import { IconSettings } from "@/components/icons";

// Screen 3 — the player's profile: customizable banner + name, then their record
// (points, accuracy, streaks, per-league standings, accuracy by category).
export const dynamic = "force-dynamic";

const NAME_ERR: Record<string, string> = {
  short: `השם קצר מדי (לפחות ${NAME_MIN_LEN} תווים).`,
  long: `השם ארוך מדי (עד ${NAME_MAX_LEN} תווים).`,
  same: "זה כבר השם שלך.",
  cooldown: "מוקדם מדי לשינוי שם.",
  missing: "שגיאה — נסו שוב.",
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: { edit?: string; named?: string; nameerr?: string; claimed?: string };
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) return <Banned />;

  const d = await profileDashboard(user!.id);
  const achievements = await userAchievements(user!.id);
  const tasks = await userTasks(user!.id);
  const xp = await userXp(user!.id);
  const frame = xp.ringGradient ?? xp.ring; // tier-colored avatar frame ("מסגרת")
  const banner = bannerById(user!.banner);
  const shareText = `🎯 אני ב"אמרתי לכם": ${d.totalPoints} נקודות · ${d.accuracy}% דיוק · ${achievements.earnedCount} תגים. בואו לראות אם תנצחו אותי!`;
  const nameStatus = nameChangeStatus(user!);
  const daysLeft = nameStatus.nextAt
    ? Math.max(1, Math.ceil((nameStatus.nextAt - Date.now()) / 86400_000))
    : 0;
  const editing = searchParams.edit === "1";
  const currentBanner = user!.banner ?? DEFAULT_BANNER;

  // All the headline numbers up top; per-league standings + breakdowns live
  // behind "נתונים מתקדמים".
  const kpis = [
    { value: <CountUp value={d.totalPoints} />, label: "נקודות", accent: "text-brand" },
    { value: `${d.accuracy}%`, label: "דיוק כללי" },
    { value: d.currentStreak, label: "רצף נוכחי 🔥" },
    { value: d.longestStreak, label: "שיא רצף" },
    { value: `${d.correctCount}/${d.resolvedCount}`, label: "ניחושים נכונים" },
    { value: d.leaguesCount, label: "ליגות" },
  ];

  return (
    <AppShell
      leagueId={d.leagues[0]?.id}
      leagues={d.leagues}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 lg:p-6">
        {/* Banner header — action buttons sit on the cover so the name gets the
            full row width (otherwise it's crushed to "…" on a phone). */}
        <section className="card overflow-hidden">
          <div className="relative h-24 w-full lg:h-32" style={{ background: banner.gradient }}>
            <div className="absolute end-3 top-3 flex items-center gap-2">
              <Link href={editing ? "/profile" : "/profile?edit=1"} className="btn-ghost btn-sm">
                {editing ? "סגור" : "ערוך פרופיל"}
              </Link>
              <Link href="/settings" className="btn-ghost btn-sm" title="הגדרות" aria-label="הגדרות">
                <IconSettings className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <div className="flex items-end gap-4 px-4 pb-4">
            {/* Tier-colored frame around the avatar — the level "מסגרת" reward,
                with the level number tucked into the corner. */}
            <div className="relative -mt-10 shrink-0">
              <div className="rounded-full p-[3px] ring-4 ring-surface" style={{ background: frame }}>
                <Avatar name={user!.display_name} color={user!.avatar_color} icon={user!.avatar_icon} size={80} />
              </div>
              <span
                className="absolute -bottom-1 end-0 grid h-7 min-w-7 place-items-center rounded-full border-2 border-surface px-1 text-xs font-extrabold leading-none tabular-nums text-ink"
                style={{ background: frame }}
                title={`רמה ${xp.level} · ${xp.title}`}
              >
                {xp.level}
              </span>
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-extrabold lg:text-3xl">{user!.display_name}</h1>
                <LevelBadge level={xp.level} showTitle />
              </div>
              <p className="mt-0.5 line-clamp-2 text-sm text-muted">
                {d.bestLeague ? `מקום ${d.bestLeague.rank} ב${d.bestLeague.name}` : "עוד לא הצטרפת לליגה"}
                {" · "}{d.pendingCount} ניחושים ממתינים
              </p>
            </div>
          </div>
        </section>

        {/* Level & XP progress — always visible, the forward-motion centerpiece. */}
        <LevelCard info={xp} breakdown={xp.breakdown} />

        {/* Edit panel */}
        {editing && (
          <section className="card flex flex-col gap-5 p-5">
            <div>
              <label className="label">שם תצוגה</label>
              {nameStatus.allowed ? (
                <form action={updateNameAction} className="flex gap-2">
                  <input
                    className="input flex-1"
                    name="name"
                    defaultValue={user!.display_name}
                    maxLength={NAME_MAX_LEN}
                    minLength={NAME_MIN_LEN}
                    required
                  />
                  <SubmitButton className="btn-brand shrink-0" pendingText="שומר…">שמור שם</SubmitButton>
                </form>
              ) : (
                <div className="rounded-xl bg-surface-2 px-4 py-2.5 text-sm text-muted">
                  ניתן לשנות שם שוב בעוד {daysLeft} ימים
                </div>
              )}
              <p className="mt-1 text-xs text-faint">
                {nameStatus.freeLeft > 0
                  ? `נותרו לכם ${nameStatus.freeLeft} שינויי שם חופשיים. אחר כך — פעם ב-${NAME_CHANGE_COOLDOWN_DAYS} יום.`
                  : `אפשר לשנות שם פעם ב-${NAME_CHANGE_COOLDOWN_DAYS} יום. עד ${NAME_MAX_LEN} תווים.`}
              </p>
              {searchParams.named && <p className="mt-1 text-xs font-bold text-correct">השם עודכן ✓</p>}
              {searchParams.nameerr && (
                <p className="mt-1 text-xs font-bold text-wrong">{NAME_ERR[searchParams.nameerr] ?? "לא ניתן לעדכן שם."}</p>
              )}
            </div>

            <div>
              <label className="label">לוגו (אווטאר)</label>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
                <form action={updateAvatarAction}>
                  <input type="hidden" name="icon" value="none" />
                  <button
                    type="submit"
                    title="ראשי תיבות"
                    className={`flex w-full items-center justify-center rounded-xl border-2 p-1 transition-transform hover:scale-[1.05] ${
                      !user!.avatar_icon ? "border-brand" : "border-transparent"
                    }`}
                  >
                    <Avatar name={user!.display_name} color={user!.avatar_color} size={34} />
                  </button>
                </form>
                {AVATAR_ICONS.map((em) => (
                  <form action={updateAvatarAction} key={em}>
                    <input type="hidden" name="icon" value={em} />
                    <button
                      type="submit"
                      title={em}
                      className={`flex w-full items-center justify-center rounded-xl border-2 p-1 transition-transform hover:scale-[1.05] ${
                        user!.avatar_icon === em ? "border-brand" : "border-transparent"
                      }`}
                    >
                      <Avatar name={user!.display_name} color={user!.avatar_color} icon={em} size={34} />
                    </button>
                  </form>
                ))}
              </div>
            </div>

            <div>
              <label className="label">באנר פרופיל</label>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {BANNERS.map((b) => {
                  const active = currentBanner === b.id;
                  return (
                    <form action={updateBannerAction} key={b.id}>
                      <input type="hidden" name="banner" value={b.id} />
                      <button
                        type="submit"
                        title={b.name}
                        aria-label={`באנר ${b.name}`}
                        className={`h-11 w-full rounded-lg border-2 transition-transform hover:scale-[1.03] ${
                          active ? "border-brand" : "border-transparent"
                        }`}
                        style={{ background: b.gradient }}
                      />
                    </form>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {searchParams.claimed && Number(searchParams.claimed) > 0 && (
          <div className="animate-pop-in rounded-card border border-brand/30 bg-brand/10 p-3 text-center text-sm font-extrabold text-brand">
            🎉 אספת {searchParams.claimed} צ׳קלים מהמשימות!
          </div>
        )}

        <Tabs
          tabs={[
            { label: "📊 נתונים", content: (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        {/* Primary column — the player's record (standings now always visible). */}
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {kpis.map((k) => (
              <StatPill key={k.label} value={k.value} label={k.label} accent={k.accent} />
            ))}
          </div>

          <section className="card p-4 lg:p-5">
            <h2 className="card-head mb-3">הדירוג שלי בכל ליגה</h2>
            {d.leagues.length === 0 ? (
              <EmptyState
                emoji="🏆"
                mascot="point"
                title="עוד לא הצטרפת לליגה"
                subtitle="צרו ליגה משלכם או הצטרפו לליגה ציבורית כדי להתחיל לנחש."
                cta={{ href: "/explore", label: "מצאו ליגה" }}
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {d.leagues.map((l) => (
                  <Link
                    key={l.id}
                    href={`/league/${l.id}`}
                    className="block rounded-card bg-surface-2 p-4 transition hover:bg-surface-2/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-extrabold"><bdi>{l.name}</bdi></span>
                      {l.isPublic && <span className="chip-brand shrink-0">ציבורית</span>}
                    </div>
                    <div className="mt-3 flex items-end justify-between">
                      <div>
                        <div className="text-3xl font-extrabold leading-none tabular-nums">
                          #{l.rank}
                          <span className="ms-1 text-sm font-bold text-muted">מתוך {l.of}</span>
                        </div>
                        <div className="stat-label mt-1.5">דירוג</div>
                      </div>
                      <div className="text-end">
                        <div className="text-xl font-extrabold leading-none tabular-nums text-brand">{l.points}</div>
                        <div className="stat-label mt-1.5">נק׳ · {l.accuracy}% דיוק</div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Secondary column — activity & analysis. */}
        <div className="flex flex-col gap-6">
          <section className="card p-4 lg:p-5">
            <h2 className="card-head mb-3">הניחושים האחרונים</h2>
            {d.recent.length === 0 ? (
              <p className="text-sm text-muted">כשתתחילו לנחש, הניחושים האחרונים יופיעו כאן.</p>
            ) : (
              <RecentGuesses
                items={d.recent.map((r) => ({
                  id: r.vote.id,
                  status: r.status,
                  text: r.question.text_he,
                  leagueName: r.leagueName,
                  date: shortDateHe(r.vote.voted_at),
                }))}
              />
            )}
          </section>

          <section className="card p-4 lg:p-5">
            <h2 className="card-head mb-3">דיוק לפי קטגוריה</h2>
            {d.categories.length === 0 ? (
              <p className="text-sm text-muted">עדיין אין ניחושים שהוכרעו.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {d.categories.map((c) => (
                  <div key={c.name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-bold"><bdi>{c.name}</bdi></span>
                      <span className="text-muted tabular-nums">{c.accuracy}% · {c.correct}/{c.total}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className={`h-full rounded-full ${c.accuracy >= 50 ? "bg-correct" : "bg-wrong"}`}
                        style={{ width: `${c.accuracy}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-4 lg:p-5">
            <h2 className="card-head mb-2">התגים שלי 🏅</h2>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-muted">פתחתם {achievements.earnedCount} מתוך {achievements.badges.length} תגים</span>
              <span className="text-2xl font-extrabold tabular-nums text-brand">{achievements.earnedCount}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-brand-gradient"
                style={{ width: `${achievements.badges.length ? Math.round((achievements.earnedCount / achievements.badges.length) * 100) : 0}%` }}
              />
            </div>
          </section>
        </div>
        </div>
            ) },
            { label: (
              <span className="inline-flex items-center justify-center gap-1.5">
                ✅ משימות
                {tasks.collectable > 0 && (
                  <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-ink">{tasks.collectable}</span>
                )}
              </span>
            ), content: <div className="mx-auto w-full max-w-2xl lg:max-w-4xl"><TasksView tasks={tasks} /></div> },
            { label: "🏅 תגים", content: <BadgesGrid badges={achievements.badges} earnedCount={achievements.earnedCount} /> },
          ]}
        />

        <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <ShareButton text={shareText} label="שתף את ההישגים שלי" />
          <Link href="/feedback" className="btn-ghost w-full">💬 משוב והצעות</Link>
        </div>
      </main>
    </AppShell>
  );
}
