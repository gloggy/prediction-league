import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  getQuestion, marketState, userHolding, marketBetDetail, marketPriceHistory,
  getUserCoins, questionLikes, categoryMap, getUserLeagues, getMarketQuestions, userPortfolio, questionComments,
} from "@/lib/data";
import { NEW_USER_HOURS, NEW_USER_MAX_SHARES_PER_TRADE, MAX_SHARES_PER_TRADE } from "@/lib/constants";
import { closesAtHe, shortDateHe } from "@/lib/time";
import { AppShell } from "@/components/AppShell";
import { MarketQuestionCard } from "@/components/MarketQuestionCard";
import { MarketPriceChart } from "@/components/MarketPriceChart";
import { MarketActivity } from "@/components/MarketActivity";
import { QuestionComments } from "@/components/QuestionComments";
import { PortfolioButton } from "@/components/PortfolioButton";
import { LikeButton } from "@/components/LikeButton";
import { ShareButton } from "@/components/ShareButton";
import { CategoryChip } from "@/components/CategoryChip";
import { Checkel } from "@/components/Checkel";
import { IconBack } from "@/components/icons";

// Full market page (Polymarket/Manifold style): odds + chart + trade box +
// resolution + holders/trades on the left; related questions on the right.
export const dynamic = "force-dynamic";

export default async function MarketDetailPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const q = await getQuestion(params.id);
  if (!q || !q.is_market) redirect("/market");

  const [state, holding, detail, history, balance, likesMap, cats, leagues, allMarkets, portfolio, comments] = await Promise.all([
    marketState(q.id),
    userHolding(user!.id, q.id),
    marketBetDetail(q.id, 30, 25),
    marketPriceHistory(q.id),
    getUserCoins(user!.id),
    questionLikes(user!.id),
    categoryMap(),
    getUserLeagues(user!.id),
    getMarketQuestions(),
    userPortfolio(user!.id),
    questionComments(q.id, user!.id),
  ]);
  if (!state) redirect("/market");

  const isNew = (Date.now() - Date.parse(user!.created_at)) / 3600_000 < NEW_USER_HOURS;
  const maxShares = isNew ? NEW_USER_MAX_SHARES_PER_TRADE : MAX_SHARES_PER_TRADE;
  const cat = cats.get(q.category_id);
  const likes = likesMap.get(q.id) ?? { count: 0, liked: false };
  const shareText = `מה דעתך? "${q.text_he}" — בואו לסחור בשוק התחזיות של אמרתי לכם 📈`;

  // Leading outcome (the headline "X% chance").
  const leading = state.options.reduce((a, b) => (b.price > a.price ? b : a), state.options[0]);
  const leadingPct = Math.round((leading?.price ?? 0) * 100);
  const resolved = q.status === "resolved";
  const correctText = resolved ? q.options.find((o) => o.id === q.correct_option_id)?.text_he : null;

  // Related questions — same category first, then the rest of the open markets.
  const relatedTop = allMarkets
    .filter((x) => x.id !== q.id)
    .sort((a, b) => Number(b.category_id === q.category_id) - Number(a.category_id === q.category_id))
    .slice(0, 6);
  const relatedStates = await Promise.all(relatedTop.map((r) => marketState(r.id)));
  const related = relatedTop.map((r, i) => {
    const st = relatedStates[i];
    const lead = st ? st.options.reduce((a, b) => (b.price > a.price ? b : a), st.options[0]) : null;
    return {
      id: r.id, text: r.text_he, catName: cats.get(r.category_id)?.name_he ?? "",
      leadText: lead?.text_he ?? "", leadPct: lead ? Math.round(lead.price * 100) : null,
    };
  });

  return (
    <AppShell
      leagueId={leagues[0]?.id}
      leagues={leagues.map((l) => ({ id: l.id, name: l.name }))}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md">
        <Link href="/market" className="flex items-center gap-1 text-sm font-bold text-muted hover:text-fg">
          <IconBack className="h-4 w-4" /> שוק התחזיות
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <PortfolioButton portfolio={portfolio} />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-sm font-extrabold text-brand">
            <Checkel size={16} /> {balance}
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl p-4 lg:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          {/* MAIN COLUMN */}
          <div className="flex flex-col gap-5">
            {/* Title + odds + meta */}
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <CategoryChip name={cat?.name_he ?? ""} categoryId={q.category_id} color={cat?.color} />
                {resolved && (
                  <span className="rounded-full bg-correct/15 px-2 py-0.5 text-[11px] font-extrabold text-correct">
                    נפתר{correctText ? `: ${correctText}` : ""}
                  </span>
                )}
                {q.status === "closed" && (
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-extrabold text-muted">סגור למסחר</span>
                )}
              </div>

              <h1 className="text-2xl font-extrabold leading-snug lg:text-3xl">{q.text_he}</h1>

              <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold leading-none tabular-nums">{leadingPct}%</span>
                  <span className="text-sm text-muted">סיכוי ל<bdi className="font-bold text-fg">{leading?.text_he}</bdi></span>
                </div>
                <div className="ms-auto">
                  <LikeButton questionId={q.id} count={likes.count} liked={likes.liked} />
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span>👥 {state.traderCount} סוחרים</span>
                <span>🔁 {state.tradeCount} עסקאות</span>
                <span className="inline-flex items-center gap-1">מחזור <Checkel size={12} /> <span className="font-bold tabular-nums text-fg">{state.volume}</span></span>
                <span>⏳ {closesAtHe(q.closes_at)}</span>
              </div>
            </div>

            {/* Price chart */}
            {history && history.labels.length > 1 ? (
              <MarketPriceChart history={history} />
            ) : (
              <section className="card p-6 text-center text-sm text-muted">
                📈 הגרף ייפתח אחרי שיתחילו לסחור.
              </section>
            )}

            {/* Trade box (only while open) */}
            {q.status === "open" ? (
              <MarketQuestionCard
                embedded
                question={{ id: q.id, text_he: q.text_he, category_id: q.category_id, closes_at: q.closes_at, options: q.options }}
                categoryName={cat?.name_he ?? ""}
                categoryColor={cat?.color}
                state={state}
                holding={holding}
                balance={balance}
                maxShares={maxShares}
                reveal
                likes={likes}
                detail={detail}
              />
            ) : (
              <section className="card p-5 text-center text-sm font-semibold text-muted">
                המסחר בשוק הזה נסגר.
              </section>
            )}

            {/* Rules & details (collapsible, open by default) */}
            <details className="card group p-0" open>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 lg:p-5 [&::-webkit-details-marker]:hidden">
                <span className="card-head">📋 כללים ופרטים</span>
                <svg className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
              </summary>
              <div className="border-t border-line/70 px-4 pb-4 pt-3 lg:px-5">
                <p className="text-sm text-muted">
                  {resolved ? (
                    <>השוק נפתר. התוצאה הנכונה: <span className="font-bold text-fg"><bdi>{correctText}</bdi></span>. כל מניה בתוצאה הזו שווה 1 צ׳קל, והשאר 0.</>
                  ) : (
                    <>כשהתוצאה תתברר ייקבע מי צדק. כל מניה בתוצאה הנכונה תשווה <span className="font-bold text-fg">1 צ׳קל</span>, והשאר 0. האחוז ליד כל תוצאה = כמה כולם בטוחים בה כרגע.</>
                  )}
                </p>

                {/* The market's resolution rules, written by the manager when the
                    market was created/edited (what makes each outcome win). */}
                {q.resolve_rules?.trim() && (
                  <div className="mt-3 rounded-xl bg-surface-2 p-3">
                    <p className="mb-1 text-xs font-extrabold text-faint">📏 כללי הכרעה</p>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-fg">{q.resolve_rules}</p>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-surface-2 px-3 py-2">
                    <div className="text-faint">נסגר למסחר</div>
                    <div className="font-bold">{closesAtHe(q.closes_at)}</div>
                  </div>
                  {q.resolves_at && (
                    <div className="rounded-lg bg-surface-2 px-3 py-2">
                      <div className="text-faint">צפי הכרעה</div>
                      <div className="font-bold">{shortDateHe(q.resolves_at)}</div>
                    </div>
                  )}
                  <div className="rounded-lg bg-surface-2 px-3 py-2">
                    <div className="text-faint">מחזור מסחר</div>
                    <div className="inline-flex items-center gap-1 font-bold">{state.volume} <Checkel size={12} /></div>
                  </div>
                  <div className="rounded-lg bg-surface-2 px-3 py-2">
                    <div className="text-faint">נפתח</div>
                    <div className="font-bold">{shortDateHe(q.opens_at)}</div>
                  </div>
                </div>
              </div>
            </details>

            {/* Holders / Trades */}
            <MarketActivity detail={detail} options={state.options} reveal />

            {/* Comments on this bet */}
            <QuestionComments questionId={q.id} comments={comments} canModerate={isAdmin(user)} />

            <ShareButton text={shareText} label="שתף את השוק" />
          </div>

          {/* SIDEBAR — related questions */}
          <aside className="flex flex-col gap-4 lg:sticky lg:top-[4.5rem]">
            <section className="card p-4">
              <h2 className="card-head mb-3">שאלות קשורות</h2>
              {related.length === 0 ? (
                <p className="text-sm text-muted">אין שאלות קשורות פתוחות כרגע.</p>
              ) : (
                <div className="flex flex-col divide-y divide-line">
                  {related.map((r) => (
                    <Link
                      key={r.id}
                      href={`/market/${r.id}`}
                      className="flex items-start justify-between gap-3 py-3 transition-colors first:pt-0 last:pb-0 hover:opacity-80"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-sm font-bold">{r.text}</span>
                        {r.catName && <span className="mt-0.5 block text-[11px] text-muted"><bdi>{r.catName}</bdi></span>}
                      </span>
                      {r.leadPct !== null && (
                        <span className="shrink-0 text-end">
                          <span className="block text-base font-extrabold leading-none tabular-nums text-brand">{r.leadPct}%</span>
                          <span className="mt-0.5 block max-w-[5.5rem] truncate text-[10px] text-faint"><bdi>{r.leadText}</bdi></span>
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="card p-4">
              <h2 className="card-head mb-2">מה זה שוק התחזיות?</h2>
              <p className="text-sm text-muted">
                המחיר של כל תוצאה = ההסתברות שהשוק נותן לה. קונים מניות בתוצאה שמאמינים בה —
                <span className="font-bold text-fg"> מניה מנצחת שווה 1 צ׳קל</span>, מפסידה 0. אפשר למכור בכל רגע.
                הכול בצ׳קלים, בלי כסף אמיתי.
              </p>
              <Link href="/market" className="btn-ghost btn-sm mt-3 w-full">לכל השווקים</Link>
            </section>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
