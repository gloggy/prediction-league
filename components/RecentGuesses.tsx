"use client";

import { useState } from "react";

export type GuessStatus = "correct" | "wrong" | "poll" | "pending";

export interface RecentGuessVM {
  id: string;
  status: GuessStatus;
  text: string;
  leagueName: string;
  date: string;
}

const TONE: Record<GuessStatus, string> = {
  correct: "bg-correct/20 text-correct",
  wrong: "bg-wrong/20 text-wrong",
  poll: "bg-info/15 text-info",
  pending: "bg-surface-2 text-muted",
};
const ICON: Record<GuessStatus, string> = { correct: "✓", wrong: "✕", poll: "💬", pending: "…" };
const TITLE: Record<GuessStatus, string> = {
  correct: "צדקת",
  wrong: "טעית",
  poll: "דעת קהל — לא נספר",
  pending: "ממתין לתוצאה",
};

// The "הניחושים האחרונים" list. Collapsed by default to the latest 3; a toggle
// expands to show the rest (and collapses back).
const COLLAPSED = 3;

export function RecentGuesses({ items }: { items: RecentGuessVM[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, COLLAPSED);
  const hidden = items.length - COLLAPSED;

  return (
    <div className="overflow-hidden rounded-card bg-surface-2/40">
      <div className="divide-y divide-line">
        {shown.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-3 py-2.5">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${TONE[r.status]}`}
              title={TITLE[r.status]}
            >
              {ICON[r.status]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-sm font-semibold">{r.text}</p>
              <p className="text-xs text-muted"><bdi>{r.leagueName}</bdi></p>
            </div>
            <span className="shrink-0 text-xs text-muted tabular-nums">{r.date}</span>
          </div>
        ))}
      </div>

      {items.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-1 border-t border-line px-3 py-2.5 text-xs font-bold text-muted transition-colors hover:text-fg"
          aria-expanded={open}
        >
          {open ? "הצג פחות" : `הצג עוד ${hidden}`}
          <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </button>
      )}
    </div>
  );
}
