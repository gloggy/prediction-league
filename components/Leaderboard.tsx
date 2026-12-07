"use client";

import { useState } from "react";
import { Avatar } from "./Avatar";
import { AppCard } from "./AppCard";
import { ShareButton } from "./ShareButton";
import { LevelBadge } from "./LevelBadge";
import type { PlayerCardStats } from "@/lib/data";

export interface LeaderRowVM {
  userId: string;
  rank: number;
  name: string;
  color: string;
  icon?: string;
  points: number;
  accuracy: number;
  level: number;
  prevRank: number | null;
}

// How many rows a long table shows while collapsed (plus your own row).
const TOP = 5;

// The league table. Rows are tappable — opening a card with that player's
// success stats. Tables longer than TOP collapse to the top TOP + your own row,
// with an in-place "show all / show less" toggle.
export function Leaderboard({
  rows,
  meId,
  stats,
  title = "טבלת הליגה",
}: {
  rows: LeaderRowVM[];
  meId: string;
  stats: Record<string, PlayerCardStats>;
  title?: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const card = selected ? stats[selected] : null;

  const isLong = rows.length > TOP;
  const meRow = rows.find((r) => r.userId === meId);
  const shown = isLong && !expanded ? rows.slice(0, TOP) : rows;
  // Collapsed and the player sits outside the top → pin their own row below, so
  // "your place" is always visible without expanding.
  const meOutside = isLong && !expanded && !!meRow && meRow.rank > TOP;

  // Gold / silver / bronze for the top three.
  const MEDAL: Record<number, { badge: string; row: string }> = {
    1: { badge: "bg-gradient-to-br from-[#FFE27A] to-[#FFB02E] text-[#3a2a00] animate-medal-glow", row: "bg-brand/[0.06]" },
    2: { badge: "bg-gradient-to-br from-[#EDF1F7] to-[#9AA6B8] text-[#23303f]", row: "bg-info/[0.05]" },
    3: { badge: "bg-gradient-to-br from-[#F3B98D] to-[#C77B3B] text-[#3a1f0a]", row: "bg-[#CD7F32]/[0.06]" },
  };

  const renderRow = (r: LeaderRowVM) => {
    const me = r.userId === meId;
    const medal = MEDAL[r.rank];
    return (
      <button
        key={r.userId}
        onClick={() => setSelected(r.userId)}
        className={`grid w-full grid-cols-[2rem_minmax(0,1fr)_2.75rem_2.75rem] items-center gap-1.5 px-3 py-3 text-start transition-colors hover:bg-surface-2/60 sm:grid-cols-[2.5rem_1fr_4rem_4rem] sm:gap-2 sm:px-4 ${
          me ? "bg-brand/[0.07]" : medal?.row ?? ""
        }`}
      >
        <span className="flex items-center gap-1">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm font-extrabold ${
              medal ? `${medal.badge} shadow-sm` : "text-muted"
            }`}
          >
            {r.rank === 1 ? "👑" : r.rank}
          </span>
          {r.prevRank != null && r.prevRank > r.rank && (
            <span className="text-[10px] font-bold text-correct">▲{r.prevRank - r.rank > 1 ? r.prevRank - r.rank : ""}</span>
          )}
          {r.prevRank != null && r.prevRank < r.rank && (
            <span className="text-[10px] font-bold text-wrong">▼{r.rank - r.prevRank > 1 ? r.rank - r.prevRank : ""}</span>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="shrink-0"><Avatar name={r.name} color={r.color} icon={r.icon} size={32} /></span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className={`break-words font-bold leading-tight ${me ? "text-brand" : ""}`}>
              {r.name}{me && " (אתה)"}
            </span>
            <LevelBadge level={r.level} />
          </span>
        </span>
        <span className="text-center font-extrabold tabular-nums">{r.points}</span>
        <span className="text-center text-sm text-muted tabular-nums">{r.accuracy}%</span>
      </button>
    );
  };

  // A victory stand above the standings (only the main league table). #1 sits
  // center, raised + glowing; 2nd/3rd flank it. Pure presentation over rows we
  // already have; the table below is untouched.
  const showPodium = rows.length >= 3 && title === "טבלת הליגה";

  return (
    <>
      {showPodium && (
        <div className="hero-band rounded-hero mb-3 grid grid-cols-3 items-end gap-2 px-3 py-4 pt-5">
          {[rows[1], rows[0], rows[2]].map((r) => {
            const center = r.rank === 1;
            const medal = MEDAL[r.rank];
            const me = r.userId === meId;
            return (
              <button
                key={r.userId}
                onClick={() => setSelected(r.userId)}
                className={`flex min-w-0 flex-col items-center gap-1 text-center ${center ? "-mt-4" : ""}`}
              >
                <div className="relative">
                  <span className={center ? "block rounded-full ring-2 ring-brand/60 animate-medal-glow" : ""}>
                    <Avatar name={r.name} color={r.color} icon={r.icon} size={center ? 58 : 44} />
                  </span>
                  <span className={`absolute -bottom-1.5 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full text-xs font-extrabold shadow-sm ${medal?.badge ?? "bg-surface-3 text-muted"}`}>
                    {r.rank === 1 ? "👑" : r.rank}
                  </span>
                </div>
                <bdi className={`mt-2 w-full truncate text-xs font-bold ${me ? "text-brand" : ""}`}>{r.name}</bdi>
                <span className="text-sm font-extrabold tabular-nums text-brand">{r.points}</span>
              </button>
            );
          })}
        </div>
      )}

    <AppCard title={title} action={`${rows.length} משתתפים`} padded={false}>
      <div className="grid grid-cols-[2rem_minmax(0,1fr)_2.75rem_2.75rem] items-center gap-1.5 px-3 py-2 text-xs font-bold text-faint sm:grid-cols-[2.5rem_1fr_4rem_4rem] sm:gap-2 sm:px-4">
        <span>#</span><span>שם</span><span className="text-center">נק׳</span><span className="text-center">דיוק</span>
      </div>
      <div className="divide-y divide-line">
        {shown.map(renderRow)}
        {meOutside && (
          <>
            <div className="py-1 text-center text-xs leading-none text-faint">⋯</div>
            {renderRow(meRow!)}
          </>
        )}
      </div>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="block w-full border-t border-line px-4 py-3 text-center text-sm font-bold text-brand hover:bg-surface-2/40"
        >
          {expanded ? "הצג פחות ▲" : `הצג את כל הטבלה (${rows.length}) ▾`}
        </button>
      )}

      {card && <PlayerStatsModal stats={card} isMe={card.id === meId} onClose={() => setSelected(null)} />}
    </AppCard>
    </>
  );
}

function PlayerStatsModal({ stats, isMe, onClose }: { stats: PlayerCardStats; isMe: boolean; onClose: () => void }) {
  const cells = [
    { value: stats.totalPoints, label: "נקודות", accent: "text-brand" },
    { value: `${stats.accuracy}%`, label: "דיוק" },
    { value: stats.currentStreak > 0 ? `🔥${stats.currentStreak}` : "—", label: "רצף" },
    { value: `${stats.correctCount}/${stats.resolvedCount}`, label: "נכונים" },
    { value: stats.longestStreak, label: "שיא רצף" },
    { value: stats.leaguesCount, label: "ליגות" },
  ];
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card animate-pop-in w-full max-w-sm p-6 text-center shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center">
          <Avatar name={stats.name} color={stats.color} icon={stats.icon} size={76} />
        </div>
        <h3 className="mt-3 text-xl font-extrabold">
          {stats.name}{isMe && " (אתה)"}
        </h3>
        <div className="mt-1 flex items-center justify-center gap-2">
          <LevelBadge level={stats.level} showTitle />
          <span className="text-xs font-bold text-muted tabular-nums">{stats.xp.toLocaleString("he-IL")} XP</span>
        </div>
        <p className="mt-1 text-xs text-muted">הסטטיסטיקה ב״אמרתי לכם״</p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {cells.map((c) => (
            <div key={c.label} className="card-2 p-3">
              <div className={`text-2xl font-extrabold leading-none tabular-nums ${c.accent ?? "text-fg"}`}>{c.value}</div>
              <div className="stat-label mt-1.5">{c.label}</div>
            </div>
          ))}
        </div>

        {isMe && (
          <div className="mt-4">
            <ShareButton
              text={`🎯 אני ב"אמרתי לכם": ${stats.totalPoints} נק׳ · ${stats.accuracy}% דיוק${stats.currentStreak > 0 ? ` · רצף ${stats.currentStreak} 🔥` : ""}. בואו תתחרו בי!`}
              label="שתף את ההישגים"
            />
          </div>
        )}
        <button className="btn-ghost mt-3 w-full" onClick={onClose}>סגור</button>
      </div>
    </div>
  );
}
