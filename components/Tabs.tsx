"use client";

import { useState } from "react";

// A generic in-page segmented toggle. Each tab is rendered on the server and
// passed in as `content`; switching is instant (no reload, no refetch). Used by
// the league and profile screens to split a crowded page into focused views.
export function Tabs({ tabs, initial = 0 }: { tabs: { label: React.ReactNode; content: React.ReactNode }[]; initial?: number }) {
  const [i, setI] = useState(initial);
  return (
    <div className="flex flex-col gap-5">
      <div
        className="mx-auto grid w-full max-w-sm gap-1 rounded-2xl border border-line bg-surface-2 p-1"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setI(idx)}
            aria-pressed={idx === i}
            className={`rounded-xl py-2.5 text-sm font-extrabold transition-all duration-200 active:scale-[0.97] ${
              idx === i ? "bg-brand-gradient text-[#0A0E1F] shadow-glow" : "text-muted hover:bg-surface-3/60 hover:text-fg"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* `key` remounts the panel on every switch so the entrance animation
          actually replays (without it React reused the node and only the first
          mount animated). */}
      <div key={i} className="animate-tab-in">{tabs[i]?.content}</div>
    </div>
  );
}
