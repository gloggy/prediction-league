import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { userPortfolio, getUserLeagues } from "@/lib/data";
import { AppShell } from "@/components/AppShell";
import { Banned } from "@/components/Banned";
import { EmptyState } from "@/components/EmptyState";
import { Checkel } from "@/components/Checkel";
import { IconBack } from "@/components/icons";

// "התיק שלי" — a full page (not a cramped modal) listing every market position.
// Open positions link straight to their market so you can buy more or sell;
// settled ones are kept as history. A static segment, so it wins over
// /market/[id] for the /market/portfolio path.
export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) return <Banned />;

  const [portfolio, leagues] = await Promise.all([
    userPortfolio(user!.id),
    getUserLeagues(user!.id),
  ]);
  const open = portfolio.positions.filter((p) => p.status === "open");
  const settled = portfolio.positions.filter((p) => p.status !== "open");

  return (
    <AppShell
      leagueId={leagues[0]?.id}
      leagues={leagues.map((l) => ({ id: l.id, name: l.name }))}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md lg:rounded-b-card lg:px-6">
        <Link
          href="/market"
          aria-label="חזרה לשוק"
          prefetch
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-line-2 hover:text-fg"
        >
          <IconBack className="h-[18px] w-[18px]" />
        </Link>
        <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight">💼 התיק שלי</h1>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4 lg:p-6">
        {/* Summary */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="card flex flex-col items-center gap-1 p-3">
            <div className="inline-flex items-center gap-1 text-xl font-extrabold tabular-nums">{portfolio.cash} <Checkel size={15} /></div>
            <div className="stat-label">מזומן פנוי</div>
          </div>
          <div className="card flex flex-col items-center gap-1 p-3">
            <div className="inline-flex items-center gap-1 text-xl font-extrabold tabular-nums text-info">{portfolio.positionsValue} <Checkel size={15} /></div>
            <div className="stat-label">שווי פוזיציות</div>
          </div>
          <div className="card flex flex-col items-center gap-1 border border-brand/30 bg-brand/[0.06] p-3">
            <div className="inline-flex items-center gap-1 text-xl font-extrabold tabular-nums text-brand">{portfolio.total} <Checkel size={15} /></div>
            <div className="stat-label">שווי כולל</div>
          </div>
        </div>

        {/* Open positions — tap to buy more or sell on the market. */}
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="section-title">📈 פוזיציות פתוחות</h2>
            {open.length > 0 && <span className="text-xs font-medium text-faint">לחצו על פוזיציה כדי לקנות עוד או למכור</span>}
          </div>

          {open.length === 0 ? (
            <div className="card p-2">
              <EmptyState
                emoji="📈"
                mascot="think"
                title="אין לך פוזיציות פתוחות"
                subtitle="בחרו שוק וקנו מניות בתוצאה שאתם מאמינים בה — אם צדקתם, כל מניה שווה צ׳קל."
                cta={{ href: "/market", label: "לשוק התחזיות ›" }}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {open.map((p) => {
                const pnl = p.value - p.invested;
                return (
                  <Link
                    key={`${p.questionId}-${p.optionText}`}
                    href={`/market/${p.questionId}`}
                    prefetch
                    className="card card-hover flex flex-col gap-2.5 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="line-clamp-2 text-sm font-extrabold leading-snug">{p.questionText}</p>
                      <span className="shrink-0 text-xs font-bold text-muted">›</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-info/10 px-2.5 py-1 text-xs font-extrabold text-info">
                        📈 <bdi>{p.optionText}</bdi>
                      </span>
                      <span className="text-xs font-semibold text-muted">{p.shares} מניות · {p.pct}%</span>
                    </div>
                    <div className="flex items-end justify-between gap-2 border-t border-line/70 pt-2.5">
                      <div>
                        <div className="inline-flex items-center gap-1 text-lg font-extrabold tabular-nums">{p.value} <Checkel size={14} /></div>
                        <div className="stat-label">שווי נוכחי</div>
                      </div>
                      <div className="text-end">
                        <div className={`text-sm font-extrabold tabular-nums ${pnl >= 0 ? "text-correct" : "text-wrong"}`}>
                          {/* dir=ltr so the +/- sits on the left of the digits (RTL flips it otherwise). */}
                          <span dir="ltr">{pnl >= 0 ? "+" : ""}{pnl}</span>
                        </div>
                        <div className="stat-label">רווח/הפסד · הושקעו {p.invested}</div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Settled positions — history (can't be changed anymore). */}
        {settled.length > 0 && (
          <section>
            <h2 className="section-title mb-2">🏁 פוזיציות שהוכרעו</h2>
            <div className="card divide-y divide-line overflow-hidden">
              {settled.map((p) => {
                const won = p.status === "won";
                return (
                  <div key={`${p.questionId}-${p.optionText}`} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="line-clamp-1 text-sm font-bold">{p.questionText}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        <bdi className="font-semibold text-fg">{p.optionText}</bdi> · {p.shares} מניות · הושקעו {p.invested}
                      </p>
                    </div>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${won ? "bg-correct/15 text-correct" : "bg-wrong/15 text-wrong"}`}>
                      {won ? <>✓ זכית <span dir="ltr">+{p.value}</span> <Checkel size={11} /></> : "✗ הפסד"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <Link href="/market" prefetch className="btn-ghost w-full">
          ‹ חזרה לשוק התחזיות
        </Link>
      </main>
    </AppShell>
  );
}
