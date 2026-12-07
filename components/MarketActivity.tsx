"use client";

import { useState } from "react";
import type { MarketBetDetail } from "@/lib/data";
import { Avatar } from "./Avatar";
import { Checkel } from "./Checkel";

interface ActOption { id: string; text_he: string; price: number }

function ago(iso: string): string {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "עכשיו";
  if (m < 60) return `${m} ד׳`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ש׳`;
  return `${Math.floor(h / 24)} י׳`;
}

// Manifold/Polymarket-style activity panel: tab between the biggest holders
// (grouped by outcome, with "to win" = shares and "spent" = invested) and the
// most recent trades.
export function MarketActivity({
  detail, options, reveal,
}: {
  detail: MarketBetDetail;
  options: ActOption[];
  reveal: boolean;
}) {
  const [tab, setTab] = useState<"holders" | "trades">("holders");
  const [open, setOpen] = useState(false); // collapsed by default — opened on demand

  const columns = options
    .map((o) => ({
      ...o,
      pct: Math.round(o.price * 100),
      holders: detail.topHolders.filter((h) => h.optionId === o.id),
    }))
    .filter((c) => c.holders.length > 0);

  const total = detail.holdersTotal + detail.tradesTotal;

  return (
    <section className="card overflow-hidden">
      {/* Collapsed by default: the price + your position lead the page; the
          holders/trades social proof is one tap away when the user is curious. */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-sm font-extrabold"
      >
        <span className="flex items-center gap-2">
          מחזיקים ועסקאות
          {total > 0 && (
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted tabular-nums">
              {detail.holdersTotal} · {detail.tradesTotal}
            </span>
          )}
        </span>
        <svg className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
      <div className="border-t border-line/70">
      {/* Tabs */}
      <div className="flex border-b border-line/70 text-sm font-extrabold">
        <button
          type="button"
          onClick={() => setTab("holders")}
          className={`flex-1 px-4 py-3 transition-colors ${tab === "holders" ? "border-b-2 border-brand text-fg" : "text-muted hover:text-fg"}`}
        >
          מחזיקים{detail.holdersTotal > 0 ? ` · ${detail.holdersTotal}` : ""}
        </button>
        <button
          type="button"
          onClick={() => setTab("trades")}
          className={`flex-1 px-4 py-3 transition-colors ${tab === "trades" ? "border-b-2 border-brand text-fg" : "text-muted hover:text-fg"}`}
        >
          עסקאות{detail.tradesTotal > 0 ? ` · ${detail.tradesTotal}` : ""}
        </button>
      </div>

      <div className="p-4">
        {tab === "holders" ? (
          columns.length === 0 ? (
            <p className="py-2 text-center text-sm text-muted">עוד אין מחזיקים — היו הראשונים לסחור.</p>
          ) : (
            <>
              <p className="mb-3 text-[11px] text-faint">
                הירוק = כמה צ׳קלים לזכייה אם התוצאה תצדק · הושקע = כמה כבר הוצא.
              </p>
              <div className={`grid gap-x-6 gap-y-4 ${columns.length >= 2 ? "sm:grid-cols-2" : ""}`}>
                {columns.map((c) => (
                  <div key={c.id}>
                    <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-line/60 pb-1.5">
                      <span className="truncate font-extrabold"><bdi>{c.text_he}</bdi></span>
                      {reveal && <span className="shrink-0 text-sm font-extrabold tabular-nums text-muted">{c.pct}%</span>}
                    </div>
                    <div className="flex flex-col gap-2">
                      {c.holders.map((h, i) => (
                        <div key={`${c.id}-${i}`} className="flex items-center gap-2">
                          <Avatar name={h.name} color={h.color} icon={h.icon} size={24} />
                          <span className="min-w-0 flex-1 truncate text-sm font-bold"><bdi>{h.name}</bdi></span>
                          <span className="shrink-0 text-end">
                            <span className="inline-flex items-center gap-0.5 text-sm font-extrabold tabular-nums text-correct">
                              {h.shares} <Checkel size={12} />
                            </span>
                            <span className="block text-[10px] tabular-nums text-faint">הושקע {h.invested}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )
        ) : detail.lastTrades.length === 0 ? (
          <p className="py-2 text-center text-sm text-muted">אין עדיין מסחר בשוק הזה.</p>
        ) : (
          <div className="flex flex-col divide-y divide-line">
            {detail.lastTrades.map((t, i) => (
              <div key={`t${i}`} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
                <Avatar name={t.name} color={t.color} icon={t.icon} size={24} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold"><bdi>{t.name}</bdi></span>
                {reveal && <span className="hidden max-w-[7rem] truncate text-xs text-muted sm:inline"><bdi>{t.optionText}</bdi></span>}
                <span className={`shrink-0 text-[11px] font-extrabold ${t.side === "buy" ? "text-correct" : "text-wrong"}`}>
                  {t.side === "buy" ? "קנה" : "מכר"} {t.shares}
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-extrabold tabular-nums">
                  {t.coins} <Checkel size={12} />
                </span>
                <span className="w-10 shrink-0 text-end text-[11px] tabular-nums text-faint">{ago(t.at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      )}
    </section>
  );
}
