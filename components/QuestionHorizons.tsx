import type { ReactNode } from "react";
import { QuestionCard } from "./QuestionCard";
import type { QuestionRowItem } from "./QuestionRows";
import type { Category } from "@/lib/types";

export type Horizon = "daily" | "weekly" | "long";

const DAY = 86_400_000;

// Derive a question's time horizon from how soon it CLOSES (its urgency), not its
// full open→close window. This is what keeps the board both full and fresh: a
// question can open today and sit in "השבוע", then graduate to "להיום" on the day
// it actually closes — so "this week's matches" are all answerable now yet still
// surface as today's action on their day. (opensAt is kept for the call sites; only
// closesAt drives the bucket.)
export function questionHorizon(_opensAt: string, closesAt: string): Horizon {
  const left = Date.parse(closesAt) - Date.now();
  if (left <= 1.25 * DAY) return "daily"; // closes within ~a day → today's action
  if (left <= 8 * DAY) return "weekly"; // sometime this week
  return "long"; // a longer-range prediction
}

const META: Record<
  Horizon,
  { emoji: string; label: string; sub: string; ring: string; pill: string }
> = {
  daily: {
    emoji: "🔥",
    label: "להיום",
    sub: "נסגרות היום — ענו לפני שהזמן אוזל",
    ring: "border-brand/30",
    pill: "bg-brand/15 text-brand",
  },
  weekly: {
    emoji: "📅",
    label: "השבוע",
    sub: "יש לכם עוד כמה ימים",
    ring: "border-info/30",
    pill: "bg-info/15 text-info",
  },
  long: {
    emoji: "🎯",
    label: "טווח ארוך",
    sub: "תחזיות לטווח הרחוק",
    ring: "border-line",
    pill: "bg-surface-2 text-muted",
  },
};

const ORDER: Horizon[] = ["daily", "weekly", "long"];

// The main-screen question list, grouped by time horizon (להיום / השבוע / טווח
// ארוך) instead of by category. A completion meter sits on top (answering all is
// the hook), each section leads with the unanswered ones, and a count pill tells
// you at a glance how many still wait for you in that horizon.
export function QuestionHorizons({
  items,
  cats,
  leagueId,
  memberCount,
  voteNext,
  doneSlot,
  streak = 0,
}: {
  items: QuestionRowItem[];
  cats: Map<number, Category>;
  leagueId: string;
  memberCount: number;
  voteNext?: string; // where voteAction returns to (keeps you on this tab)
  doneSlot?: ReactNode; // shown right under the meter once everything's answered
  streak?: number; // the player's live daily streak — closes the come-back loop
}) {
  // Bucket by horizon; within a bucket, unanswered first then soonest-closing —
  // so what needs answering (and soon) sits at the top of each section.
  const buckets = new Map<Horizon, QuestionRowItem[]>();
  for (const x of items) {
    const h = questionHorizon(x.q.opens_at, x.q.closes_at);
    const arr = buckets.get(h) ?? [];
    arr.push(x);
    buckets.set(h, arr);
  }
  // Stable order: soonest-closing first, regardless of whether it's answered yet.
  // (We deliberately DON'T sort answered ones to the end — that made a just-
  // answered card jump away mid-session; keeping the order fixed lets the player
  // answer in place and swipe to the next card. Answered cards just show "בחרת".)
  for (const arr of buckets.values()) {
    arr.sort((a, b) => Date.parse(a.q.closes_at) - Date.parse(b.q.closes_at));
  }

  const total = items.length;
  const answered = items.filter((x) => x.vote).length;
  const left = total - answered;
  const allDone = total > 0 && left === 0;
  const pct = total ? Math.round((answered / total) * 100) : 0;

  // Soonest-closing UNANSWERED question — a live countdown on the meter makes the
  // race feel urgent (the deadline was only tiny per-card text before).
  const nextCloseMs = items.filter((x) => !x.vote).reduce((m, x) => Math.min(m, Date.parse(x.q.closes_at)), Infinity);
  const leftMs = nextCloseMs - Date.now();
  const soon = Number.isFinite(nextCloseMs) && leftMs > 0 && leftMs <= DAY;
  const soonLabel = !soon ? "" : leftMs < 3_600_000 ? `${Math.max(1, Math.floor(leftMs / 60_000))} ד׳` : `${Math.floor(leftMs / 3_600_000)} ש׳`;

  return (
    <div className="flex flex-col gap-5">
      {/* Completion meter — the daily progress HUD; finishing the set is the hook. */}
      <div className={`card relative overflow-hidden bg-surface-sheen p-4 ${allDone ? "ring-1 ring-correct/30" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-extrabold">
            {allDone ? "🎉 ענית על הכל!" : `ענית על ${answered} מתוך ${total}`}
          </span>
          <span className={`text-xs font-bold ${allDone ? "text-correct" : "text-muted"}`}>
            {allDone
              ? streak > 0
                ? `🔥 ${streak} ימים ברצף — חזרו מחר לשמור עליו`
                : "חזרו מחר לשאלות חדשות"
              : soon
                ? `⏳ עוד ${soonLabel} · נשארו ${left}`
                : `נשארו ${left} ✊`}
          </span>
        </div>
        <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-black/20">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ease-out ${allDone ? "bg-correct" : "bg-brand-gradient"}`}
            style={{
              width: `${total ? Math.max(pct, 6) : 0}%`,
              boxShadow: allDone ? "0 0 12px rgb(52 211 153 / .55)" : "0 0 12px rgb(255 178 46 / .55)",
            }}
            aria-hidden
          />
        </div>
      </div>

      {/* All caught up → surface "מה הדיבור" right here, the natural next stop. */}
      {allDone && doneSlot}

      {ORDER.map((h) => {
        const arr = buckets.get(h);
        if (!arr || arr.length === 0) return null;
        const m = META[h];
        const open = arr.filter((x) => !x.vote).length;
        // Don't dump the whole pile at once — show a digestible chunk (long-run
        // questions accumulate, so they're capped hardest). The cards are already
        // sorted unanswered-first, so what's hidden is the least urgent; answer
        // the visible ones and the next batch surfaces on the next load.
        const VISIBLE = h === "long" ? 5 : h === "weekly" ? 8 : 12;
        const shown = arr.slice(0, VISIBLE);
        const hidden = arr.length - shown.length;
        return (
          <section key={h}>
            <div className={`mb-2.5 flex items-center gap-2.5 rounded-xl border ${m.ring} bg-surface px-3 py-2`}>
              <span className="text-lg leading-none" aria-hidden>{m.emoji}</span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold leading-tight">{m.label}</h3>
                <p className="truncate text-[11px] text-muted">{m.sub}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                  open > 0 ? m.pill : "bg-correct/15 text-correct"
                }`}
              >
                {open > 0 ? `${open} ממתינות` : "✓ הושלם"}
              </span>
            </div>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3">
              {shown.map((x) => {
                const c = cats.get(x.q.category_id);
                return (
                  <div
                    key={x.q.id}
                    className={`shrink-0 snap-start sm:w-auto ${shown.length > 1 ? "w-[82%]" : "w-full"}`}
                  >
                    <QuestionCard
                      question={x.q}
                      categoryName={c?.name_he ?? ""}
                      categoryColor={c?.color}
                      userVote={x.vote}
                      leagueId={leagueId}
                      voterCount={x.count}
                      memberCount={memberCount}
                      distribution={x.dist}
                      voteNext={voteNext}
                    />
                  </div>
                );
              })}
            </div>
            {hidden > 0 && (
              <p className="mt-1.5 px-1 text-[11px] font-semibold text-faint">
                ועוד {hidden} — ענו על אלה כדי לפנות מקום לבאות
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
