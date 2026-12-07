import { XP_REWARDS, type LevelInfo } from "@/lib/xp";

interface XpBreakdown {
  answered: number;
  correct: number;
  activeDays: number;
  leaguesCreated: number;
  friendsInvited: number;
  trades: number;
}

// The profile's progress centerpiece: tier frame + level, an XP bar to the next
// level, and a no-JS explainer of how XP is earned. XP only ever grows — so even
// when coins or rank dip, this card always shows forward motion.
export function LevelCard({ info, breakdown }: { info: LevelInfo; breakdown?: XpBreakdown }) {
  const frame = info.ringGradient ?? info.ring;
  const rows: { emoji: string; label: string; xp: number; count?: number }[] = [
    { emoji: "🎯", label: "שאלה שעניתם", xp: XP_REWARDS.answer, count: breakdown?.answered },
    { emoji: "✅", label: "ניחוש שצדקתם בו", xp: XP_REWARDS.correct, count: breakdown?.correct },
    { emoji: "🔥", label: "יום פעיל במשחק", xp: XP_REWARDS.activeDay, count: breakdown?.activeDays },
    { emoji: "🏆", label: "יצירת ליגה", xp: XP_REWARDS.leagueCreated, count: breakdown?.leaguesCreated },
    { emoji: "🤝", label: "חבר שהזמנתם והצטרף", xp: XP_REWARDS.friendInvited, count: breakdown?.friendsInvited },
    { emoji: "📈", label: "עסקה בשוק התחזיות", xp: XP_REWARDS.trade, count: breakdown?.trades },
  ];

  return (
    <section className="card p-4 lg:p-5">
      <div className="flex items-center gap-4">
        {/* Tier frame with the level number in the bowl */}
        <div
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full p-[3px] shadow-sm"
          style={{ background: frame }}
        >
          <div className="grid h-full w-full place-items-center rounded-full bg-surface text-center leading-none">
            <div>
              <div className="text-[9px] font-bold text-muted">רמה</div>
              <div className="text-xl font-extrabold tabular-nums">{info.level}</div>
            </div>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="truncate text-lg font-extrabold">
              <span className="me-1" aria-hidden>{info.emoji}</span>
              {info.title}
            </h2>
            <span className="shrink-0 text-sm font-extrabold tabular-nums text-brand">{info.xp.toLocaleString("en-US")} XP</span>
          </div>

          {/* Progress to the next level */}
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${info.progress}%`, background: frame }} />
          </div>
          <p className="mt-1 text-xs font-semibold text-muted tabular-nums">
            {info.intoLevel} / {info.span} XP · עוד {info.toNext} לרמה {info.level + 1}
          </p>
        </div>
      </div>

      {/* No-JS "how XP works" explainer */}
      <details className="group mt-3 border-t border-line/70 pt-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-muted [&::-webkit-details-marker]:hidden">
          <span>איך צוברים XP?</span>
          <span className="text-faint transition-transform group-open:rotate-180">▾</span>
        </summary>
        <p className="mt-2 text-xs text-faint">
          XP נצבר מפעילות בלבד — הוא רק עולה ולעולם לא יורד, גם כשמפסידים צ׳קלים. צ׳קלים מודדים כמה דייקתם; ה־XP מודד כמה שיחקתם.
        </p>
        <ul className="mt-3 flex flex-col divide-y divide-line/60">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center justify-between gap-2 py-1.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden>{r.emoji}</span>
                <span className="truncate">{r.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {r.count !== undefined && r.count > 0 && (
                  <span className="text-[11px] font-semibold text-muted tabular-nums">×{r.count}</span>
                )}
                <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-brand">
                  +{r.xp}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
