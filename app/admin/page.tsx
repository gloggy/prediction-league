import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  adminDashboard, adminQuestionRows, adminUsers, getCategories, categoryMap, getUserLeagues,
  getFeedback, userNameMap, todaysGenLog,
} from "@/lib/data";
import type { AdminDashboard, GenLogRow } from "@/lib/data";
import type { Feedback } from "@/lib/types";
import { jlmParts, jlmTime } from "@/lib/time";
import {
  createQuestionAction, resolveAction, cancelQuestionAction, addCategoryAction, toggleBanAction,
  deleteQuestionAction, resolveFeedbackAction, updateQuestionAction,
  publishQuestionAction,
} from "./actions";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { StatPill } from "@/components/StatPill";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CATEGORY_PALETTE } from "@/lib/category-style";
import { SubmitButton } from "@/components/SubmitButton";
import { OptionsInput } from "@/components/OptionsInput";
import { CategoryChooser } from "@/components/CategoryChooser";
import { CategorySelect } from "@/components/CategorySelect";
import { QuestionFilters } from "@/components/QuestionFilters";
import { AICreator } from "@/components/AICreator";
import type { Category, QuestionStatus } from "@/lib/types";

// Screen 4 — the owner's control room: a tabbed analytics + management console,
// inside the app shell so the side nav stays put. Email-gated.
export const dynamic = "force-dynamic";

const STATUS_HE: Record<QuestionStatus, string> = {
  draft: "טיוטה", open: "פתוחה", closed: "סגורה — להכרעה", resolved: "הוכרעה", cancelled: "בוטלה",
};
const STATUS_TONE: Record<QuestionStatus, string> = {
  draft: "bg-surface-3 text-muted",
  open: "bg-correct/15 text-correct",
  closed: "bg-brand/15 text-brand",
  resolved: "bg-surface-2 text-muted",
  cancelled: "bg-wrong/15 text-wrong",
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// UTC ISO → "YYYY-MM-DDTHH:MM" in Israel wall-clock, for datetime-local defaults
// (inverse of jlmWallClockToUtcIso used when saving).
function dtLocal(iso: string) {
  const p = jlmParts(new Date(iso));
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

function Stat({ value, label, hint, tone = "default" }: {
  value: number | string; label: string; hint?: string; tone?: "default" | "brand" | "alert";
}) {
  return <StatPill value={value} label={label} hint={hint} tone={tone} />;
}

// Transparency panel for the daily auto-generation bot — what it published and
// why it dropped the rest (reads question_gen_log; migration 0026).
function GenLogPanel({ rows, cats }: { rows: GenLogRow[]; cats: Map<number, { name_he: string }> }) {
  const published = rows.filter((r) => r.status === "published");
  const dropped = rows.filter((r) => r.status === "dropped");
  const catName = (id: number | null, topic: string | null) => cats.get(id ?? -1)?.name_he ?? topic ?? "—";
  return (
    <section className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-extrabold">🤖 יצירה אוטומטית — 24 שעות אחרונות</h3>
        <span className="text-xs font-bold text-muted">
          <span className="text-correct">{published.length} פורסמו</span> · <span className="text-wrong">{dropped.length} נדחו</span>
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">הבוט עוד לא רץ (או שטבלת היומן טרם הורצה — מיגרציה 0026).</p>
      ) : (
        <div className="flex flex-col gap-1.5 text-sm">
          {published.slice(0, 8).map((r, i) => (
            <div key={`p${i}`} className="flex items-center gap-2">
              <span className="text-correct">✓</span>
              <bdi className="font-semibold">{catName(r.category_id, r.topic)}</bdi>
              {r.est_probability != null && <span className="text-xs text-muted">p≈{Math.round(r.est_probability * 100)}%</span>}
            </div>
          ))}
          {dropped.length > 0 && (
            <details className="mt-1">
              <summary className="cursor-pointer text-xs font-bold text-muted">למה נדחו ({dropped.length})</summary>
              <div className="mt-1 flex flex-col gap-1">
                {dropped.slice(0, 12).map((r, i) => (
                  <div key={`d${i}`} className="text-xs text-muted">
                    <bdi>{catName(r.category_id, r.topic)}</bdi> — <span className="text-wrong">{r.drop_reason}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Record<string, string> }) {
  const user = await getCurrentUser();
  if (!isAdmin(user)) redirect("/login");

  const tab =
    searchParams.tab === "questions" ? "questions"
    : searchParams.tab === "users" ? "users"
    : searchParams.tab === "feedback" ? "feedback"
    : searchParams.tab === "creator" ? "creator"
    : "overview";
  const d = await adminDashboard();
  const cats = await categoryMap();
  const adminLeagues = (await getUserLeagues(user!.id)).map((l) => ({ id: l.id, name: l.name }));
  const feedback = await getFeedback();
  const unreadFeedback = feedback.filter((f) => !f.resolved).length;

  const t = jlmParts(new Date(Date.now() + 24 * 3600_000));
  const day = `${t.year}-${pad(t.month)}-${pad(t.day)}`;

  const tabs = [
    { id: "overview", label: "סקירה" },
    { id: "creator", label: "יוצר חכם 🤖" },
    { id: "questions", label: `שאלות${d.needsResolution > 0 ? ` (${d.needsResolution})` : ""}` },
    { id: "users", label: "משתמשים" },
    { id: "feedback", label: `משוב ודיווחים${unreadFeedback > 0 ? ` (${unreadFeedback})` : ""}` },
  ];

  return (
    <AppShell
      leagues={adminLeagues}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin
    >
      <div className="p-4 lg:p-6">
        <header className="sticky top-0 z-30 mb-5 border-b border-line bg-ink/80 py-3 backdrop-blur-md">
          <div className="mb-3">
            <h1 className="text-xl font-extrabold leading-tight">לוח בקרה</h1>
            <p className="text-xs text-muted">ניהול ואנליטיקה · {APP_TODAY()}</p>
          </div>
          {/* Tabs scroll horizontally and never shrink — so they stay readable
              pills on a phone instead of squeezing into clipped circles. */}
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            {tabs.map((tb) => (
              <Link
                key={tb.id}
                href={`/admin?tab=${tb.id}`}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${
                  tab === tb.id ? "bg-brand text-ink" : "bg-surface-2 text-muted hover:text-fg"
                }`}
              >
                {tb.label}
              </Link>
            ))}
          </div>
        </header>

        {tab === "overview" && <Overview d={d} />}
        {tab === "creator" && (
          <div className="flex flex-col gap-5">
            <GenLogPanel rows={await todaysGenLog()} cats={cats} />
            <AICreator categories={Array.from(cats.values()).filter((c) => c.active)} />
          </div>
        )}
        {tab === "questions" && (await Questions({ d, cats, day, searchParams }))}
        {tab === "users" && (await Users())}
        {tab === "feedback" && <FeedbackTab items={feedback} names={await userNameMap()} />}
      </div>
    </AppShell>
  );
}

// ---- Overview --------------------------------------------------------------
function Overview({ d }: { d: AdminDashboard }) {
  const maxDay = Math.max(1, ...d.votesPerDay.map((x) => x.votes));
  const maxCatVotes = Math.max(1, ...d.categories.map((c) => c.votes));
  const qbs = d.questionsByStatus;
  const qTotal = Object.values(qbs).reduce((s, n) => s + n, 0) || 1;
  const statusSeg = [
    { key: "open", label: "פתוחות", val: qbs.open, color: "#34D399" },
    { key: "closed", label: "להכרעה", val: qbs.closed, color: "#FFD23F" },
    { key: "resolved", label: "הוכרעו", val: qbs.resolved, color: "#9AA1C2" },
    { key: "draft", label: "טיוטות", val: qbs.draft, color: "#5C6A85" },
    { key: "cancelled", label: "בוטלו", val: qbs.cancelled, color: "#F87171" },
  ];

  // Stats grouped into labeled sections so the dashboard reads as a story
  // (who's here · what they're doing · the market), not a wall of numbers.
  const group = (title: string, children: React.ReactNode) => (
    <section>
      <h2 className="eyebrow mb-2">{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{children}</div>
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* What needs doing right now — the one action that can't wait. */}
      {d.needsResolution > 0 && (
        <Link
          href="/admin?tab=questions&qstatus=closed"
          className="flex items-center justify-between gap-3 rounded-card border border-brand/40 bg-brand/10 p-4 text-sm font-bold card-hover"
        >
          <span className="flex items-center gap-2"><span className="text-xl">⏳</span> {d.needsResolution} שאלות נסגרו ומחכות שתכריעו אותן</span>
          <span className="shrink-0 rounded-full bg-brand px-3 py-1 text-xs font-extrabold text-ink">להכרעה ›</span>
        </Link>
      )}

      {group("👥 הקהילה", (
        <>
          <Stat value={d.totals.users} label="משתמשים" hint={`+${d.engagement.newUsers7d} השבוע`} />
          <Stat value={d.engagement.dau} label="פעילים היום" tone="brand" />
          <Stat value={d.totals.activeUsers7d} label="פעילים השבוע" />
          <Stat value={`${d.engagement.stickiness}%`} label="דביקות" hint="DAU / WAU" />
        </>
      ))}
      {group("🎯 תוכן והשתתפות", (
        <>
          <Stat value={d.totals.questions} label="שאלות" hint={`${qbs.open} פתוחות`} />
          <Stat value={d.totals.votes} label="סה״כ הצבעות" />
          <Stat value={d.today.votes} label="הצבעות היום" hint={`ממוצע ${d.today.avgVotesPerQuestion}/שאלה`} />
          <Stat value={d.needsResolution} label="ממתינות להכרעה" tone={d.needsResolution > 0 ? "alert" : "default"} />
        </>
      ))}
      {group("📈 שוק ותחרות", (
        <>
          <Stat value={d.market.coins} label="צ׳קלים בשוק" />
          <Stat value={d.market.volume} label="נפח מסחר" hint={`${d.market.bets} עסקאות`} />
          <Stat value={d.market.openMarkets} label="שווקים פתוחים" />
          <Stat value={d.totals.leagues} label="ליגות" hint={`${d.totals.publicLeagues} ציבוריות`} />
        </>
      ))}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-extrabold">הצבעות ב-14 הימים האחרונים</h2>
            <span className="text-xs text-muted">סה״כ {d.votesPerDay.reduce((s, x) => s + x.votes, 0)}</span>
          </div>
          <div dir="ltr" className="flex h-36 items-end gap-1.5">
            {d.votesPerDay.map((x) => (
              <div key={x.date} className="group relative flex h-full flex-1 flex-col justify-end" title={`${x.label}: ${x.votes}`}>
                <span className="absolute inset-x-0 top-0 text-center text-[10px] font-bold text-muted opacity-0 transition-opacity group-hover:opacity-100">{x.votes}</span>
                <div className="w-full rounded-md bg-brand-gradient transition-all group-hover:brightness-110" style={{ height: `${Math.max(2, (x.votes / maxDay) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div dir="ltr" className="mt-1.5 flex gap-1.5">
            {d.votesPerDay.map((x) => (
              <span key={x.date} className="flex-1 text-center text-[9px] tabular-nums text-faint">{x.label}</span>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-4 font-extrabold">שאלות לפי סטטוס</h2>
          <div className="flex h-4 overflow-hidden rounded-full bg-surface-2">
            {statusSeg.filter((s) => s.val > 0).map((s) => (
              <div key={s.key} style={{ width: `${(s.val / qTotal) * 100}%`, background: s.color }} title={`${s.label}: ${s.val}`} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {statusSeg.map((s) => (
              <div key={s.key} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                <span className="text-sm font-extrabold tabular-nums">{s.val}</span>
                <span className="text-xs text-muted">{s.label}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-4 font-extrabold">קטגוריות פופולריות</h2>
          <div className="flex flex-col gap-3">
            {d.categories.filter((c) => c.questions > 0 || c.votes > 0).slice(0, 8).map((c) => (
              <div key={c.name} className="flex items-center gap-3">
                <span className="w-28 shrink-0 truncate text-sm font-bold"><bdi>{c.name}</bdi></span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${(c.votes / maxCatVotes) * 100}%` }} />
                </div>
                <span className="w-20 shrink-0 text-left text-xs text-muted tabular-nums">{c.votes} הצבעות</span>
              </div>
            ))}
            {d.categories.every((c) => c.votes === 0) && <p className="text-sm text-muted">אין עדיין הצבעות.</p>}
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="card-head border-b border-line/70 px-5 py-3">המשתמשים המובילים</div>
          <div className="divide-y divide-line">
            <div className="grid grid-cols-[1.5rem_1fr_3rem_3rem_3rem] gap-2 px-5 py-2 text-[11px] font-bold text-faint">
              <span>#</span><span>שם</span><span className="text-center">נק׳</span><span className="text-center">דיוק</span><span className="text-center">רצף</span>
            </div>
            {d.topUsers.map((u, i) => (
              <div key={u.name + i} className="grid grid-cols-[1.5rem_1fr_3rem_3rem_3rem] items-center gap-2 px-5 py-2.5">
                <span className="text-sm font-extrabold text-muted tabular-nums">{i + 1}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0"><Avatar name={u.name} color={u.color} icon={u.icon} size={26} /></span>
                  <span className="min-w-0 break-words text-sm font-bold leading-tight">{u.name}</span>
                </span>
                <span className="text-center text-sm font-extrabold tabular-nums">{u.points}</span>
                <span className="text-center text-sm text-muted tabular-nums">{u.accuracy}%</span>
                <span className="text-center text-sm tabular-nums">{u.streak > 0 ? `🔥${u.streak}` : "—"}</span>
              </div>
            ))}
            {d.topUsers.length === 0 && <p className="px-5 py-6 text-sm text-muted">אין עדיין נתונים.</p>}
          </div>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="card-head border-b border-line/70 px-5 py-3">ליגות</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="text-[11px] font-bold text-faint">
                <th className="px-5 py-2 text-start font-bold">ליגה</th>
                <th className="px-3 py-2 font-bold">חברים</th>
                <th className="px-3 py-2 font-bold">הצבעות</th>
                <th className="px-5 py-2 text-start font-bold">פעילות אחרונה</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {d.leagues.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-2.5 font-bold">
                    <span className="flex items-center gap-2">
                      <bdi className="truncate">{l.name}</bdi>
                      {l.isPublic && <span className="chip-brand">ציבורית</span>}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center tabular-nums">{l.members}</td>
                  <td className="px-3 py-2.5 text-center tabular-nums">{l.votes}</td>
                  <td className="px-5 py-2.5 text-muted">{l.lastActivity ? shortDateOf(l.lastActivity) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ---- Questions -------------------------------------------------------------
async function Questions({ d, cats, day, searchParams }: {
  d: AdminDashboard; cats: Map<number, Category>; day: string; searchParams: Record<string, string>;
}) {
  const categories = await getCategories(false);
  const activeCats = categories.filter((c) => c.active);
  // Colors already taken — so the picker can default to a free one (uniqueness)
  // and flag duplicates.
  const usedColors = new Set(categories.map((c) => c.color?.toUpperCase()).filter(Boolean) as string[]);
  const defaultColor = CATEGORY_PALETTE.find((h) => !usedColors.has(h.toUpperCase())) ?? CATEGORY_PALETTE[0];
  const rows = await adminQuestionRows();
  const filter = searchParams.qstatus;
  const catFilter = searchParams.qcat ? Number(searchParams.qcat) : null;
  let shown = rows;
  if (filter === "escalated") {
    shown = shown.filter((r) => r.q.needs_human_resolution === true);
  } else if (filter) {
    shown = shown.filter((r) => r.q.status === filter as QuestionStatus);
  }
  if (catFilter) shown = shown.filter((r) => r.q.category_id === catFilter);

  // Daily-management priority: surface what needs YOUR decision first — bot
  // escalations, then closed-but-unresolved, then live, drafts, and the rest.
  const actionRank = (r: (typeof rows)[number]) =>
    r.q.needs_human_resolution ? 0
    : r.q.status === "closed" && !r.q.correct_option_id ? 1
    : r.q.status === "open" ? 2
    : r.q.status === "draft" ? 3
    : r.q.status === "resolved" ? 4 : 5;
  shown = [...shown].sort((a, b) => actionRank(a) - actionRank(b) || Date.parse(b.q.closes_at) - Date.parse(a.q.closes_at));
  const needsAction = rows.filter((r) => r.q.needs_human_resolution || (r.q.status === "closed" && !r.q.correct_option_id)).length;

  return (
    <div className="grid gap-5 lg:grid-cols-3 lg:items-start">
      <div className="order-2 flex min-w-0 flex-col gap-5 lg:order-1 lg:col-span-1">
        <section className="card p-5">
          <h3 className="mb-3 font-extrabold">שאלה חדשה</h3>
          {searchParams.created && <p className="mb-2 text-sm text-correct">השאלה נוצרה ✓</p>}
          {searchParams.error && (
            <p className="mb-2 text-sm text-wrong">
              {searchParams.error === "time"
                ? "בדקו את הזמנים — הפתיחה חייבת להיות לפני הסגירה, וההכרעה אחרי הסגירה."
                : searchParams.error === "cat"
                ? "קטגוריה לא תקינה — בחרו קטגוריה פעילה."
                : "חסרים שדות (טקסט, קטגוריה, 2+ תשובות, זמנים)."}
            </p>
          )}
          <form action={createQuestionAction} className="flex flex-col gap-3">
            <input className="input" name="text_he" placeholder="טקסט השאלה" required />
            <div>
              <label className="label mb-1.5">קטגוריה — בחרו תחום ואז נושא</label>
              <CategoryChooser categories={activeCats} name="category_id" />
            </div>
            <OptionsInput />
            <div>
              <label className="label mb-1.5">כללי הכרעה (לשווקים) — איך נקבעת התוצאה הזוכה</label>
              <textarea
                className="input min-h-[4.5rem]"
                name="resolve_rules"
                rows={3}
                placeholder="לדוגמה: התוצאה תוכרע לפי המנצח הרשמי של גמר המונדיאל 2026. אם המשחק יבוטל — השוק יבוטל וההימורים יוחזרו."
              />
            </div>
            <div className="grid gap-3">
              <label className="label -mb-1">נפתחת</label>
              <input className="input" type="datetime-local" name="opens_at" defaultValue={`${day}T09:00`} required />
              <label className="label -mb-1">נסגרת</label>
              <input className="input" type="datetime-local" name="closes_at" defaultValue={`${day}T21:00`} required />
              <label className="label -mb-1">צפי הכרעה</label>
              <input className="input" type="datetime-local" name="resolves_at" defaultValue={`${day}T22:00`} />
            </div>
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" name="is_market" className="h-4 w-4 accent-brand" />
              שאלת שוק (בטא) — הימור על קופה משותפת
            </label>
            <label className="flex items-start gap-2 text-sm font-bold">
              <input type="checkbox" name="self_resolve" className="mt-0.5 h-4 w-4 accent-brand" />
              <span>נפתרת לפי הרוב (Evergreen) — נסגרת לבד, והתשובה הנכונה היא מה שרוב המצביעים בחרו. ללא צורך בהכרעה ידנית.</span>
            </label>
            <SubmitButton className="btn-brand w-full" pendingText="יוצר…">צור שאלה</SubmitButton>
          </form>
        </section>

        <section className="card p-5">
          <h3 className="mb-3 font-extrabold">קטגוריה חדשה</h3>
          {searchParams.cat && <p className="mb-2 text-sm text-correct">הקטגוריה נוספה ✓</p>}
          <form action={addCategoryAction} className="flex flex-col gap-3">
            <input className="input" name="slug" placeholder="slug (אנגלית)" required />
            <input className="input" name="name_he" placeholder="שם בעברית" required />
            <div>
              <label className="label">צבע הקטגוריה</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_PALETTE.map((hex) => {
                  const taken = usedColors.has(hex.toUpperCase());
                  return (
                    <label key={hex} className="relative cursor-pointer" title={taken ? "כבר בשימוש" : hex}>
                      <input
                        type="radio"
                        name="color"
                        value={hex}
                        defaultChecked={hex === defaultColor}
                        className="peer sr-only"
                      />
                      <span
                        className="block h-8 w-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-surface transition peer-checked:ring-fg/80 peer-focus-visible:ring-fg/80"
                        style={{ background: hex }}
                      />
                      {taken && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-extrabold text-[#0A0E1F]">
                          ✓
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-faint">✓ = כבר בשימוש. ברירת המחדל היא צבע פנוי כדי לשמור על ייחודיות.</p>
            </div>
            <button className="btn-ghost w-full" type="submit">הוסף קטגוריה</button>
          </form>
        </section>
      </div>

      <section className="order-1 card overflow-hidden lg:order-2 lg:col-span-2">
        <div className="flex flex-col gap-3 border-b border-line/70 px-4 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="card-head">כל השאלות</span>
            <span className="text-xs font-semibold text-muted">{shown.length} שאלות</span>
          </div>
          <QuestionFilters
            categories={activeCats}
            status={filter ?? ""}
            cat={catFilter}
            needsResolution={d.needsResolution}
          />
        </div>
        {searchParams.resolved && <p className="px-4 pt-3 text-sm text-correct">השאלה הוכרעה והנקודות חושבו ✓</p>}
        {searchParams.cancelled && <p className="px-4 pt-3 text-sm text-muted">השאלה בוטלה.</p>}
        {searchParams.deleted && <p className="px-4 pt-3 text-sm text-wrong">השאלה נמחקה.</p>}
        {searchParams.edited && <p className="px-4 pt-3 text-sm text-correct">השאלה עודכנה ✓</p>}
        {searchParams.published && <p className="px-4 pt-3 text-sm text-correct">השאלה פורסמה ועלתה לאוויר 🚀</p>}

        {/* Your daily job, up top: these are sorted to the front of the list. */}
        {needsAction > 0 && (
          <div className="flex items-center gap-2 border-b border-brand/30 bg-brand/10 px-4 py-2.5 text-sm font-extrabold text-brand">
            <span aria-hidden>⚡</span>
            <span>{needsAction} שאלות מחכות להכרעה שלך — מופיעות ראשונות</span>
          </div>
        )}

        <div className="divide-y divide-line">
          {shown.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">אין שאלות בסטטוס הזה.</p>}
          {shown.map(({ q, votes, bets, pool }) => {
            const resolved = q.status === "resolved";
            const open = q.status === "open" || q.status === "closed";
            const isDraft = q.status === "draft";
            return (
              <div key={q.id} className="p-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <span className="chip"><bdi>{cats.get(q.category_id)?.name_he}</bdi></span>
                    {q.is_market && <span className="chip-brand">שוק</span>}
                    {q.needs_human_resolution && <span className="rounded-full bg-wrong/10 px-2 py-0.5 text-[11px] font-bold text-wrong">🤖 הועבר מהסוכן</span>}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[q.status]}`}>{STATUS_HE[q.status]}</span>
                </div>
                <p className="text-sm font-bold">{q.text_he}</p>
                <p className="mb-2 mt-1 text-[11px] text-faint">
                  {q.is_market ? `${bets} טריידים · נפח ${pool} צ׳קלים` : `${votes} הצבעות`} · נסגרת {jlmTime(new Date(q.closes_at))}
                </p>
                {resolved && (
                  <p className="text-sm text-correct">✓ תשובה נכונה: {q.options.find((o) => o.id === q.correct_option_id)?.text_he}</p>
                )}
                {resolved && q.resolution_evidence && (
                  <p className="mt-0.5 text-xs text-muted">🔎 <bdi>{q.resolution_evidence}</bdi></p>
                )}

                {/* Resolve / cancel — the key action for live & closed questions. */}
                {open && (
                  <div className="flex flex-wrap items-center gap-2">
                    <form action={resolveAction} className="flex flex-1 gap-2">
                      <input type="hidden" name="questionId" value={q.id} />
                      <select className="input flex-1" name="correct_option_id" required defaultValue="">
                        <option value="" disabled>בחר תשובה נכונה</option>
                        {q.options.map((o) => <option key={o.id} value={o.id} className="bg-surface">{o.text_he}</option>)}
                      </select>
                      <SubmitButton className="btn-brand btn-sm shrink-0" pendingText="מכריע…">הכרע</SubmitButton>
                    </form>
                    <form action={cancelQuestionAction}>
                      <input type="hidden" name="questionId" value={q.id} />
                      <button className="btn-ghost btn-sm" type="submit">בטל</button>
                    </form>
                  </div>
                )}

                {/* Draft: publish now. */}
                {isDraft && (
                  <form action={publishQuestionAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="questionId" value={q.id} />
                    <SubmitButton className="btn-brand btn-sm" pendingText="מפרסם…">🚀 פרסם עכשיו</SubmitButton>
                    <span className="text-[11px] text-faint">תיפתח מיד · זמני הסגירה נשמרים</span>
                  </form>
                )}

                {/* Actions row: a single edit-everything panel (any non-resolved
                    question) + delete. Keeps the list tidy — details are folded
                    behind "ערוך" instead of shown inline. */}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <form action={deleteQuestionAction}>
                    <input type="hidden" name="questionId" value={q.id} />
                    <ConfirmButton
                      message="למחוק את השאלה לצמיתות? יימחקו גם ההצבעות וההימורים שלה (הימורים פעילים יוחזרו לשחקנים)."
                      className="text-xs font-bold text-wrong/80 transition-colors hover:text-wrong"
                    >
                      🗑 מחק
                    </ConfirmButton>
                  </form>
                </div>

                {!resolved && (
                  <details className="mt-2 rounded-xl border border-line bg-surface-2/40">
                    <summary className="cursor-pointer list-none px-3 py-2 text-xs font-bold text-muted [&::-webkit-details-marker]:hidden">
                      ✏️ ערוך שאלה — טקסט, תשובות, נושא וזמנים
                    </summary>
                    <form action={updateQuestionAction} className="flex flex-col gap-2.5 px-3 pb-3">
                      <input type="hidden" name="questionId" value={q.id} />
                      <div>
                        <label className="label mb-1 text-[11px]">טקסט השאלה</label>
                        <input className="input" name="text_he" defaultValue={q.text_he} required />
                      </div>
                      <div>
                        <label className="label mb-1 text-[11px]">תשובות</label>
                        <OptionsInput initial={q.options.map((o) => o.text_he)} />
                      </div>
                      <div>
                        <label className="label mb-1 text-[11px]">קטגוריה</label>
                        <CategorySelect categories={activeCats} name="category_id" defaultValue={q.category_id} />
                      </div>
                      <div>
                        <label className="label mb-1 text-[11px]">כללי הכרעה (לשווקים)</label>
                        <textarea className="input min-h-[3.5rem] px-2 py-1.5 text-xs" name="resolve_rules" rows={2} defaultValue={q.resolve_rules ?? ""} placeholder="איך נקבעת התוצאה הזוכה" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="label -mb-1 text-[11px]">נפתחת</label>
                          <input className="input px-2 py-1.5 text-xs" type="datetime-local" name="opens_at" defaultValue={dtLocal(q.opens_at)} required />
                        </div>
                        <div>
                          <label className="label -mb-1 text-[11px]">נסגרת</label>
                          <input className="input px-2 py-1.5 text-xs" type="datetime-local" name="closes_at" defaultValue={dtLocal(q.closes_at)} required />
                        </div>
                        <div className="col-span-2">
                          <label className="label -mb-1 text-[11px]">צפי הכרעה</label>
                          <input className="input px-2 py-1.5 text-xs" type="datetime-local" name="resolves_at" defaultValue={q.resolves_at ? dtLocal(q.resolves_at) : ""} />
                        </div>
                      </div>
                      {open && <p className="text-[11px] text-faint">שימו לב: שינוי מספר/סדר התשובות בשאלה פתוחה עלול לבלבל הצבעות קיימות.</p>}
                      <SubmitButton className="btn-brand btn-sm" pendingText="שומר…">שמור שינויים</SubmitButton>
                    </form>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ---- Users -----------------------------------------------------------------
async function Users() {
  const users = await adminUsers();
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line/70 px-5 py-3">
        <span className="card-head">משתמשים</span>
        <span className="text-xs text-muted">{users.length} סה״כ</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] text-sm">
          <thead>
            <tr className="text-[11px] font-bold text-faint">
              <th className="px-4 py-2 text-start font-bold">משתמש</th>
              <th className="px-2 py-2 font-bold">נק׳</th>
              <th className="px-2 py-2 font-bold">דיוק</th>
              <th className="px-2 py-2 font-bold">רצף</th>
              <th className="px-2 py-2 font-bold">צ׳קלים</th>
              <th className="px-2 py-2 font-bold">ליגות</th>
              <th className="px-2 py-2 font-bold">הצבעות</th>
              <th className="px-4 py-2 text-center font-bold">פעולה</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id} className={u.banned ? "opacity-60" : ""}>
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2">
                    <Avatar name={u.name} color={u.color} icon={u.icon} size={28} />
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{u.name}{u.banned && " 🚫"}</span>
                      <span className="block truncate text-[11px] text-faint">{u.email}</span>
                    </span>
                  </span>
                </td>
                <td className="px-2 py-2.5 text-center font-bold tabular-nums">{u.points}</td>
                <td className="px-2 py-2.5 text-center text-muted tabular-nums">{u.accuracy}%</td>
                <td className="px-2 py-2.5 text-center tabular-nums">{u.streak > 0 ? `🔥${u.streak}` : "—"}</td>
                <td className="px-2 py-2.5 text-center tabular-nums">{u.coins}</td>
                <td className="px-2 py-2.5 text-center tabular-nums">{u.leagues}</td>
                <td className="px-2 py-2.5 text-center text-muted tabular-nums">{u.votes}</td>
                <td className="px-4 py-2.5 text-center">
                  <form action={toggleBanAction}>
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="banned" value={u.banned ? "0" : "1"} />
                    <button
                      type="submit"
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        u.banned ? "bg-correct/15 text-correct" : "bg-wrong/15 text-wrong"
                      }`}
                    >
                      {u.banned ? "שחרר" : "חסום"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---- Feedback & reports ----------------------------------------------------
function FeedbackCard({ f, names }: { f: Feedback; names: Map<string, string> }) {
  return (
    <div className={`card p-4 ${f.resolved ? "opacity-60" : ""}`}>
      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-faint">
        <span className="font-bold text-muted">{names.get(f.user_id ?? "") ?? "משתמש"}</span>
        <span className="tabular-nums">{shortDateTimeOf(f.created_at)}</span>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm">{f.message}</p>
      <form action={resolveFeedbackAction} className="mt-3">
        <input type="hidden" name="id" value={f.id} />
        <input type="hidden" name="resolved" value={f.resolved ? "0" : "1"} />
        <button
          type="submit"
          className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
            f.resolved ? "bg-surface-2 text-muted" : "bg-correct/15 text-correct"
          }`}
        >
          {f.resolved ? "החזר לפתוח" : "סמן כטופל ✓"}
        </button>
      </form>
    </div>
  );
}

function FeedbackTab({ items, names }: { items: Feedback[]; names: Map<string, string> }) {
  // User reports (from the 🚩 report button) are stored as feedback with a 🚩
  // prefix — split them out so they're easy to find and act on.
  const reports = items.filter((f) => f.message.startsWith("🚩"));
  const suggestions = items.filter((f) => !f.message.startsWith("🚩"));
  const openReports = reports.filter((f) => !f.resolved).length;
  return (
    <section className="flex flex-col gap-3">
      <div className="card p-4 text-sm text-muted">
        דיווחי משתמשים (🚩 על שאלות / ליגות / הודעות / תגובות) והצעות ומשוב. סמנו ✓ כשטיפלתם.
      </div>

      <h3 className="section-title mt-1">🚩 דיווחים{openReports > 0 ? ` · ${openReports} פתוחים` : ""}</h3>
      {reports.length === 0 ? (
        <div className="card p-6 text-center text-sm text-muted">אין דיווחים.</div>
      ) : (
        reports.map((f) => <FeedbackCard key={f.id} f={f} names={names} />)
      )}

      <h3 className="section-title mt-4">💬 משוב והצעות</h3>
      {suggestions.length === 0 ? (
        <div className="card p-6 text-center text-sm text-muted">אין עדיין משוב.</div>
      ) : (
        suggestions.map((f) => <FeedbackCard key={f.id} f={f} names={names} />)
      )}
    </section>
  );
}

function shortDateTimeOf(iso: string) {
  const p = jlmParts(new Date(iso));
  return `${p.day}.${p.month} ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

// Today's date in Hebrew, for the dashboard subtitle.
function APP_TODAY() {
  const p = jlmParts(new Date());
  return `${p.day}.${p.month}.${p.year}`;
}

// Short Hebrew date for the leagues table.
function shortDateOf(iso: string) {
  const p = jlmParts(new Date(iso));
  return `${p.day}.${p.month}`;
}
