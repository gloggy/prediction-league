import { tierFor } from "@/lib/xp";

// A compact "רמה N" status chip shown next to a player's name (leaderboard,
// player card). Its color/emoji reflect the tier, so a high level reads as
// prestige at a glance — the social-status payoff of the XP track.
export function LevelBadge({
  level,
  showTitle = false,
  className = "",
}: {
  level: number;
  showTitle?: boolean; // also show the tier name ("חד עין")
  className?: string;
}) {
  const tier = tierFor(level);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] px-2.5 py-1 text-[13px] font-extrabold leading-none ${className}`}
      style={{
        borderColor: tier.ring,
        color: tier.ring,
        background: `${tier.ring}1A`, // ~10% tint
      }}
      title={`רמה ${level} · ${tier.title}`}
    >
      <span aria-hidden className="text-[15px] leading-none">{tier.emoji}</span>
      <span className="tabular-nums">רמה {level}</span>
      {showTitle && <span className="font-bold opacity-90">· {tier.title}</span>}
    </span>
  );
}
