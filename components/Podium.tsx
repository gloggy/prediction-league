import { Avatar } from "./Avatar";
import { LevelBadge } from "./LevelBadge";
import type { LeaderRowVM } from "./Leaderboard";

// All-time top-3 as a real podium: 1st in the center on the tallest step, 2nd
// and 3rd flanking. `dir="ltr"` pins the visual order (2 · 1 · 3) so it doesn't
// mirror on the RTL page; Hebrew names stay correct via <bdi>. Presentational —
// the full standings table sits right below it.
const STEP = {
  1: { h: "h-24", grad: "from-[#FFE27A] to-[#FFB02E]", ring: "ring-[#FFD23F]", text: "text-[#3a2a00]", emoji: "👑", avatar: 64, pts: "text-brand" },
  2: { h: "h-[4.5rem]", grad: "from-[#EDF1F7] to-[#9AA6B8]", ring: "ring-[#C7D0DD]", text: "text-[#23303f]", emoji: "🥈", avatar: 52, pts: "text-fg" },
  3: { h: "h-14", grad: "from-[#F3B98D] to-[#C77B3B]", ring: "ring-[#D9925A]", text: "text-[#3a1f0a]", emoji: "🥉", avatar: 52, pts: "text-fg" },
} as const;

function Column({ row, meId }: { row: LeaderRowVM; meId: string }) {
  const s = STEP[row.rank as 1 | 2 | 3];
  const me = row.userId === meId;
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
      <span className="text-lg leading-none" aria-hidden>{s.emoji}</span>
      <span className={`rounded-full ring-2 ${s.ring}`}>
        <Avatar name={row.name} color={row.color} icon={row.icon} size={s.avatar} />
      </span>
      <span className="flex max-w-full flex-col items-center gap-0.5">
        <span className={`max-w-full truncate text-xs font-extrabold ${me ? "text-brand" : ""}`}>
          <bdi>{row.name}</bdi>
        </span>
        <LevelBadge level={row.level} />
      </span>
      {/* Points sit ABOVE the pedestal (on the card, not inside the short
          colored step) so 3rd place is just as readable as 1st. */}
      <span className="inline-flex items-baseline gap-1 tabular-nums">
        <span className={`text-base font-black leading-none ${s.pts}`}>{row.points}</span>
        <span className="text-[10px] font-bold text-muted">נק׳</span>
      </span>
      {/* The pedestal step — its varying height conveys the ranking; it carries
          just the big rank number. */}
      <div className={`mt-0.5 flex w-full ${s.h} items-center justify-center rounded-t-xl bg-gradient-to-b ${s.grad} ${s.text}`}>
        <span className="text-xl font-black leading-none">{row.rank}</span>
      </div>
    </div>
  );
}

export function Podium({ rows, meId }: { rows: LeaderRowVM[]; meId: string }) {
  const top = rows.slice(0, 3);
  if (top.length < 2) return null; // a podium needs at least a 1st and 2nd

  const byRank = (r: number) => top.find((x) => x.rank === r);
  // Visual order: 2nd · 1st · 3rd (Olympic), pinned with dir=ltr.
  const order = [byRank(2), byRank(1), byRank(3)].filter(Boolean) as LeaderRowVM[];

  return (
    <section className="card overflow-hidden p-4">
      <h2 className="card-head mb-3">🏆 הפודיום — כל הזמנים</h2>
      <div dir="ltr" className="flex items-end justify-center gap-2">
        {order.map((r) => (
          <Column key={r.userId} row={r} meId={meId} />
        ))}
      </div>
    </section>
  );
}
