import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  getMarketQuestions, marketState, getUserCoins, coinLeaderboard,
  userPortfolio, categoryMap, getUserLeagues, questionLikes,
} from "@/lib/data";
import { categoryColor } from "@/lib/category-style";
import { groupCategories } from "@/lib/category-groups";
import type { Category } from "@/lib/types";
import { AppShell } from "@/components/AppShell";
import { MarketListCard } from "@/components/MarketListCard";
import { LogoMark } from "@/components/Logo";
import { PortfolioButton } from "@/components/PortfolioButton";
import { Avatar } from "@/components/Avatar";
import { EmptyState } from "@/components/EmptyState";
import { CountUp } from "@/components/CountUp";
import { Checkel } from "@/components/Checkel";

// Beta — "שוק התחזיות": an LMSR automated market maker (see lib/lmsr.ts). Each
// outcome has a live price = implied probability; a winning share settles at
// 1 צ׳קל. Separate from league scoring.
export const dynamic = "force-dynamic";

const TRADE_ERR: Record<string, string> = {
  closed: "השוק נסגר לפני שהעסקה נקלטה.",
  balance: "אין מספיק צ׳קלים לעסקה.",
  holding: "אין לך מספיק מניות למכירה.",
  size: "כמות גדולה מדי לעסקה אחת.",
  rate: "רגע — האטו את קצב המסחר ונסו שוב.",
  amount: "כמות לא תקינה.",
  option: "תוצאה לא תקינה.",
  unavailable: "המסחר לא זמין כרגע.",
};

export default async function MarketPage({ searchParams }: { searchParams: { cat?: string; tradeerr?: string; traded?: string; q?: string; f?: string; g?: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const balance = await getUserCoins(user!.id);
  const cats = await categoryMap();
  const open = await getMarketQuestions();
  const likes = await questionLikes(user!.id);

  // Live LMSR state per question (most-traded first, like Polymarket trending).
  const withStateRaw = await Promise.all(
    open.map(async (q) => ({ q, state: await marketState(q.id) })),
  );
  const withState = withStateRaw
    .filter((x) => x.state)
    .sort((a, b) => (b.state!.traderCount - a.state!.traderCount) || (b.state!.tradeCount - a.state!.tradeCount));

  const NEW_MS = 48 * 3600_000; // "✨ חדש" — created in the last two days
  const isNew = (q: (typeof open)[number]) => Date.now() - Date.parse(q.created_at) < NEW_MS;

  const catIds = [...new Set(open.map((q) => q.category_id))];
  const selectedCat = searchParams.cat ? Number(searchParams.cat) : null;
  const query = (searchParams.q ?? "").trim();
  const feed = searchParams.f === "hot" ? "hot" : searchParams.f === "new" ? "new" : null;

  // Two-row category nav (Polymarket-style): the general topic groups go on the
  // top row; the specific categories of the chosen group go on the row below.
  const marketCats = catIds.map((id) => cats.get(id)).filter(Boolean) as Category[];
  const groups = groupCategories(marketCats); // { key, label, items }[]
  const activeGroup =
    groups.find((g) => g.key === searchParams.g) ??
    (selectedCat ? groups.find((g) => g.items.some((c) => c.id === selectedCat)) : undefined);
  const activeGroupKey = activeGroup?.key ?? null;
  const specificCats = activeGroup ? activeGroup.items : marketCats;

  let shown = withState.filter((x) => {
    if (query && !x.q.text_he.includes(query)) return false;
    if (selectedCat) return x.q.category_id === selectedCat;
    if (activeGroup) return activeGroup.items.some((c) => c.id === x.q.category_id);
    return true;
  });
  if (feed === "hot") shown = shown.filter((x) => x.state!.tradeCount > 0);
  if (feed === "new") shown = [...shown].sort((a, b) => Date.parse(b.q.created_at) - Date.parse(a.q.created_at));

  // Compose hrefs that preserve the other filters (feed ↔ group ↔ category ↔ search).
  const mkHref = (over: { cat?: number | null; f?: string | null; g?: string | null }) => {
    const p = new URLSearchParams();
    const cat = over.cat !== undefined ? over.cat : selectedCat;
    const f = over.f !== undefined ? over.f : feed;
    const g = over.g !== undefined ? over.g : activeGroupKey;
    if (cat) p.set("cat", String(cat));
    if (g) p.set("g", g);
    if (f) p.set("f", f);
    if (query) p.set("q", query);
    const s = p.toString();
    return s ? `/market?${s}` : "/market";
  };

  const coins = await coinLeaderboard();
  const portfolio = await userPortfolio(user!.id);
  const myLeagues = await getUserLeagues(user!.id);

  const chip = (href: string, label: string, active: boolean, color?: string) => (
    <Link
      key={href}
      href={href}
      scroll={false}
      style={active && color ? { backgroundColor: `${color}24`, borderColor: `${color}73`, color } : undefined}
      className={`inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-bold transition-colors ${
        active
          ? color
            ? ""
            : "border-brand bg-brand/15 text-brand"
          : "border-line bg-surface-2 text-muted hover:border-line-2 hover:text-fg"
      }`}
    >
      {color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />}
      <bdi>{label}</bdi>
    </Link>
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
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <LogoMark size={26} className="shrink-0" />
          <h1 className="truncate text-lg font-extrabold">שוק התחזיות</h1>
          <span className="shrink-0 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-extrabold text-brand">בטא</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <PortfolioButton portfolio={portfolio} />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-sm font-extrabold text-brand">
            <Checkel size={16} /> <CountUp value={balance} />
          </span>
        </div>
      </header>

      <main className="flex flex-col gap-6 p-4 lg:p-6">
        {/* Markets */}
        <div id="markets-top" className="flex min-w-0 scroll-mt-20 flex-col gap-4">
          {searchParams.traded && (
            <div className="animate-pop-in rounded-card border border-correct/30 bg-correct/10 p-3 text-center text-sm font-bold text-correct">
              העסקה בוצעה! 🎉
            </div>
          )}
          {searchParams.tradeerr && (
            <div className="animate-pop-in rounded-card border border-wrong/30 bg-wrong/10 p-3 text-center text-sm font-bold text-wrong">
              {TRADE_ERR[searchParams.tradeerr] ?? "העסקה לא בוצעה."}
            </div>
          )}
          {/* Row 1 — general: the feeds + the topic groups (Polymarket top nav). */}
          <div className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            {chip(mkHref({ f: feed === "hot" ? null : "hot", cat: null, g: null }), "🔥 חם", feed === "hot")}
            {chip(mkHref({ f: feed === "new" ? null : "new", cat: null, g: null }), "✨ חדש", feed === "new")}
            {groups.map((g) => chip(mkHref({ g: g.key, cat: null, f: null }), g.label, activeGroupKey === g.key))}
          </div>

          {/* Search (Polymarket-style) — a GET form, so it needs no client JS.
              Keeps the active feed + group + category while you search. */}
          <form action="/market" method="get" className="relative">
            {selectedCat && <input type="hidden" name="cat" value={selectedCat} />}
            {activeGroupKey && <input type="hidden" name="g" value={activeGroupKey} />}
            {feed && <input type="hidden" name="f" value={feed} />}
            <span className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center text-muted">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="חיפוש שוק…"
              className="input w-full ps-10"
              aria-label="חיפוש שוק"
            />
            {query && (
              <Link
                href={(() => { const p = new URLSearchParams(); if (selectedCat) p.set("cat", String(selectedCat)); if (activeGroupKey) p.set("g", activeGroupKey); if (feed) p.set("f", feed); const s = p.toString(); return s ? `/market?${s}` : "/market"; })()}
                className="absolute inset-y-0 end-3 flex items-center text-xs font-bold text-muted hover:text-fg"
              >
                נקה ✕
              </Link>
            )}
          </form>

          {/* Row 2 — specific categories of the chosen group (below the search). */}
          <div className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
            {chip(mkHref({ cat: null, g: null, f: null }), "הכל", selectedCat === null && activeGroupKey === null && feed === null)}
            {specificCats.map((c) => chip(mkHref({ cat: c.id }), c.name_he ?? "", selectedCat === c.id, categoryColor(c.id, c.color)))}
          </div>

          {/* How it works (expandable) + a quick jump to the צ׳קלים table.
              items-start (not stretch) keeps the "טבלה" button compact when the
              explainer expands — otherwise it stretched into a tall bar. */}
          <div className="flex items-start gap-2">
            <details className="group flex-1 rounded-card border border-brand/25 bg-brand/[0.07] open:bg-brand/10">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-sm font-bold text-fg [&::-webkit-details-marker]:hidden">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand/20 text-[11px] font-extrabold text-brand">i</span>
                איך עובד שוק התחזיות?
                <svg className="ms-auto h-4 w-4 text-muted transition-transform group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
              </summary>
              <p className="px-3.5 pb-3.5 text-sm leading-relaxed text-muted">
                כל שאלה היא שוק. לכל תשובה יש <span className="font-bold text-fg">סיכוי באחוזים</span> — וזה גם המחיר שלה.
                קונים "מניות" בתשובה שמאמינים בה; אם צדקתם, כל מניה שווה <span className="font-bold text-fg">1 צ׳קל</span>.
                אפשר למכור בכל רגע. הכל ב<span className="font-bold text-fg">צ׳קלים</span> — מטבע המשחק, בלי כסף אמיתי.
              </p>
            </details>
            <Link
              href="#coins"
              title="לטבלת הצ׳קלים"
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-card border border-line bg-surface-2 px-3.5 py-2.5 text-center text-xs font-extrabold text-fg card-hover"
            >
              <Checkel size={16} />
              טבלה
            </Link>
          </div>

          <div className="flex items-baseline justify-between">
            <h2 className="section-title">
              {query ? "🔎 תוצאות חיפוש" : feed === "new" ? "✨ שווקים חדשים" : feed === "hot" ? "🔥 הכי חם עכשיו" : "🔥 הנושאים החמים"}
            </h2>
            <span className="text-xs font-medium text-faint">{shown.length} שווקים</span>
          </div>

          {shown.length === 0 ? (
            <div className="card p-2">
              <EmptyState
                emoji={query ? "🔎" : "📈"}
                mascot="think"
                title={query ? "לא נמצאו שווקים" : "אין שווקים פתוחים כרגע"}
                subtitle={query ? `אין שוק שתואם "${query}". נסו מילה אחרת או נקו את החיפוש.` : "נסו קטגוריה אחרת, או חזרו מאוחר יותר — שווקים חדשים נפתחים כל הזמן."}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map(({ q, state }) => (
                <MarketListCard
                  key={q.id}
                  question={{ id: q.id, text_he: q.text_he, category_id: q.category_id, closes_at: q.closes_at, options: q.options }}
                  categoryName={cats.get(q.category_id)?.name_he ?? ""}
                  categoryColor={cats.get(q.category_id)?.color}
                  state={state!}
                  likes={likes.get(q.id) ?? { count: 0, liked: false }}
                  hot={state!.traderCount >= 5}
                  isNew={isNew(q)}
                  href={`/market/${q.id}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* צ׳קלים leaderboard — centered card at the bottom; the "טבלה" button up
            top jumps here (#coins). Shows the top 10 + your own row. */}
        {(() => {
          const renderRow = (r: (typeof coins)[number]) => {
            const me = r.user.id === user!.id;
            return (
              <div key={r.user.id} className={`flex items-center gap-2.5 px-4 py-2.5 ${me ? "bg-brand/[0.07]" : ""}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${r.rank === 1 ? "bg-brand text-ink" : "text-muted"}`}>
                  {r.rank}
                </span>
                <span className="shrink-0"><Avatar name={r.user.display_name} color={r.user.avatar_color} icon={r.user.avatar_icon} size={26} /></span>
                <span className={`min-w-0 flex-1 break-words text-sm font-bold leading-tight ${me ? "text-brand" : ""}`}>
                  {r.user.display_name}{me && " (אתה)"}
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-extrabold tabular-nums">
                  {r.coins} <Checkel size={13} />
                </span>
              </div>
            );
          };
          const top = coins.slice(0, 10);
          const mine = coins.find((r) => r.user.id === user!.id);
          const meOutside = mine && mine.rank > 10;
          return (
            <section id="coins" className="flex w-full scroll-mt-24 flex-col gap-3 lg:mx-auto lg:max-w-2xl">
              <div className="card overflow-hidden">
                <div className="card-head flex items-center gap-1.5 border-b border-line/70 px-4 py-3">
                  טבלת הצ׳קלים <Checkel size={16} />
                </div>
                <div className="divide-y divide-line">
                  {top.map(renderRow)}
                  {meOutside && (
                    <>
                      <div className="py-1 text-center text-xs leading-none text-faint">⋯</div>
                      {renderRow(mine!)}
                    </>
                  )}
                </div>
              </div>
              {/* Back up to the search + markets (the table sits at the bottom). */}
              <Link href="#markets-top" className="btn-ghost w-full">
                ↑ חזרה לחיפוש השווקים
              </Link>
            </section>
          );
        })()}
      </main>
    </AppShell>
  );
}
