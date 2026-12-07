import type { ReactNode } from "react";

// One headline metric in a card tile. Unifies the profile KPIs, the admin
// overview stats, and the player-card cells so every number reads the same.
export function StatPill({
  value,
  label,
  hint,
  accent,
  tone = "default",
}: {
  value: ReactNode;
  label: string;
  hint?: string;
  accent?: string; // tailwind text-color class for the value (overrides tone)
  tone?: "default" | "brand" | "alert";
}) {
  const valueColor = accent ?? (tone === "brand" || tone === "alert" ? "text-brand" : "text-fg");
  return (
    <div className={`card p-4 ${tone === "alert" ? "ring-1 ring-brand/40 bg-brand/[0.06]" : ""}`}>
      <div className={`stat-num ${valueColor}`}>{value}</div>
      <div className="stat-label mt-1.5">{label}</div>
      {hint && <div className="mt-0.5 text-[11px] text-faint/80">{hint}</div>}
    </div>
  );
}
