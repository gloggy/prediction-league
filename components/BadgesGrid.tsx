import type { BadgeView } from "@/lib/badges";

// The "תגים" grid for the profile. Earned tags come first and glow gold;
// locked ones are dimmed, show a small lock on the emoji, and read their
// "how to earn" line — i.e. the task to complete.
export function BadgesGrid({ badges, earnedCount }: { badges: BadgeView[]; earnedCount: number }) {
  const pct = badges.length ? Math.round((earnedCount / badges.length) * 100) : 0;
  const ordered = [...badges].sort((a, b) => Number(b.earned) - Number(a.earned));
  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-extrabold">התגים שלי 🏅</p>
          <p className="text-sm font-bold text-muted tabular-nums">{earnedCount}/{badges.length}</p>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted">
          {earnedCount === badges.length && badges.length > 0
            ? "כל הכבוד — פתחתם את כל התגים! 👑"
            : "כל תג הוא משימה — שחקו, נחשו וסחרו כדי לפתוח את כולם."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {ordered.map((b) => (
          <div
            key={b.id}
            className={`flex flex-col items-center gap-1.5 rounded-card p-3.5 text-center transition ${
              b.earned ? "bg-brand/[0.08] ring-2 ring-brand/40" : "bg-surface-2/60"
            }`}
          >
            <div className="relative">
              <div className={`text-3xl leading-none ${b.earned ? "" : "opacity-35 grayscale"}`}>{b.emoji}</div>
              {!b.earned && (
                <span className="absolute -bottom-1 -end-1.5 text-xs" aria-hidden>🔒</span>
              )}
            </div>
            <div className={`text-sm font-extrabold leading-tight ${b.earned ? "" : "text-muted"}`}>{b.name}</div>
            <div className="text-[11px] leading-tight text-faint">{b.how}</div>
            <span
              className={`mt-auto rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                b.earned ? "bg-correct/15 text-correct" : "bg-surface-2 text-faint"
              }`}
            >
              {b.earned ? "✓ הושג" : "משימה פתוחה"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
