"use client";

import { useState } from "react";
import type { MarketPriceHistory } from "@/lib/data";

// Price-over-time chart for a market (Polymarket/Manifold style). Each outcome's
// implied probability (0-100%) is plotted on a real TIME x-axis, with a range
// switcher (שעה / יום / שבוע / חודש / הכל) that zooms the window. Plotting by
// time (not by index) is what makes switching actually re-scale the view, even
// when trades are clustered together.
const LINE_COLORS = ["#34D399", "#F87171", "#60A5FA", "#FBBF24", "#A78BFA", "#F472B6"];

const RANGES: { key: string; label: string; ms: number }[] = [
  { key: "1h", label: "שעה", ms: 3_600_000 },
  { key: "1d", label: "יום", ms: 86_400_000 },
  { key: "1w", label: "שבוע", ms: 7 * 86_400_000 },
  { key: "1m", label: "חודש", ms: 30 * 86_400_000 },
  { key: "max", label: "הכל", ms: Infinity },
];

export function MarketPriceChart({ history }: { history: MarketPriceHistory }) {
  const { optionText, series, times } = history;
  const nAll = times.length;
  const firstT = times[0] ?? Date.now();
  const lastT = times[nAll - 1] ?? Date.now();
  const now = Math.max(lastT, Date.now());

  const [range, setRange] = useState("max");
  const r = RANGES.find((x) => x.key === range) ?? RANGES[RANGES.length - 1];

  const tMin = r.ms === Infinity ? firstT : Math.max(firstT, now - r.ms);
  const tMax = now;
  const span = Math.max(1, tMax - tMin);

  // Right gutter (PADR) holds the % axis labels, Polymarket-style.
  const W = 320, H = 170, PADL = 6, PADR = 30, PADT = 10, PADB = 22;
  const plotW = W - PADL - PADR;
  const plotH = H - PADT - PADB;
  const X = (t: number) => PADL + (plotW * (t - tMin)) / span;
  const current = (i: number) => series[i][nAll - 1] ?? 0;

  // Points for one option within the window, with a carry-forward anchor at the
  // left edge and a flat segment out to "now" — so the line always spans the
  // whole window, even if no trade happened inside it.
  function windowPoints(i: number): { t: number; v: number }[] {
    const pts: { t: number; v: number }[] = [];
    let beforeVal: number | null = null;
    for (let j = 0; j < nAll; j++) {
      if (times[j] < tMin) { beforeVal = series[i][j]; continue; }
      if (times[j] > tMax) break;
      pts.push({ t: times[j], v: series[i][j] });
    }
    const startVal = beforeVal ?? pts[0]?.v ?? current(i);
    const out = [{ t: tMin, v: startVal }, ...pts.filter((p) => p.t > tMin), { t: tMax, v: current(i) }];
    return out;
  }
  const allPts = series.map((_, i) => windowPoints(i));

  // Auto-scaled Y: fit the visible values (not a fixed 0-100) so lines that
  // hover around 15-20% fill the chart instead of crawling along the floor.
  // Padded, snapped to 5s, never narrower than 10 points, clamped to [0,100].
  let vLo = Infinity, vHi = -Infinity;
  for (const pts of allPts) for (const p of pts) { if (p.v < vLo) vLo = p.v; if (p.v > vHi) vHi = p.v; }
  if (!Number.isFinite(vLo)) { vLo = 0; vHi = 100; }
  const padV = Math.max(3, (vHi - vLo) * 0.15);
  let lo = Math.max(0, Math.floor((vLo - padV) / 5) * 5);
  let hi = Math.min(100, Math.ceil((vHi + padV) / 5) * 5);
  if (hi - lo < 10) { hi = Math.min(100, lo + 10); lo = Math.max(0, hi - 10); }
  const Y = (v: number) => PADT + plotH * (1 - (v - lo) / (hi - lo));

  const grid = [0, 1, 2]; // top / middle / bottom gridlines
  const gridVal = (g: number) => Math.round(hi - ((hi - lo) * g) / 2);

  // Tick format follows the actual visible span (the "הכל" range on a young
  // market is hours, not days): ≤36h → clock time, otherwise a date.
  const fmt = (t: number) => {
    const d = new Date(t);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return span <= 36 * 3_600_000 ? `${hh}:${mm}` : `${d.getDate()}.${d.getMonth() + 1}`;
  };
  const ticks = [tMin, tMin + span / 2, tMax];

  return (
    <section className="card p-4 lg:p-5">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="card-head">📈 מחיר לאורך זמן</h2>
        <span className="text-xs font-medium text-faint">סבירות התוצאה (%)</span>
      </div>

      {/* Legend with current prices */}
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {optionText.map((t, i) => (
          <span key={i} className="inline-flex items-center gap-1.5 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: LINE_COLORS[i % LINE_COLORS.length] }} />
            <span className="max-w-[9rem] truncate font-bold"><bdi>{t}</bdi></span>
            <span className="font-extrabold tabular-nums text-muted">{current(i)}%</span>
          </span>
        ))}
      </div>

      {/* direction:ltr — the page is RTL, which flips SVG text-anchor and made
          the edge time labels render outside the canvas (clipped to "!8"). */}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ direction: "ltr" }} className="mx-auto block w-full lg:max-h-[240px]" role="img" aria-label="גרף מחיר לאורך זמן">
        {grid.map((g) => {
          const y = PADT + (plotH * g) / 2;
          return (
            <g key={g}>
              <line x1={PADL} x2={W - PADR} y1={y} y2={y} className="stroke-line" strokeWidth={1} strokeDasharray="3 4" />
              <text x={W - 2} y={y + 2.5} textAnchor="end" className="fill-faint" style={{ fontSize: 8 }}>
                {gridVal(g)}%
              </text>
            </g>
          );
        })}
        {series.map((_, i) => {
          const pts = allPts[i];
          const color = LINE_COLORS[i % LINE_COLORS.length];
          const path = pts.map((p) => `${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
          const lastP = pts[pts.length - 1];
          return (
            <g key={i}>
              <title>{`${optionText[i]} · ${current(i)}%`}</title>
              <polyline points={path} fill="none" stroke={color} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={X(lastP.t)} cy={Y(lastP.v)} r={3.2} fill={color} className="stroke-surface" strokeWidth={1.5} />
            </g>
          );
        })}
        {ticks.map((t, i) => (
          <text key={i} x={X(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"} className="fill-faint" style={{ fontSize: 8 }}>
            {fmt(t)}
          </text>
        ))}
      </svg>

      {/* Time-range switcher */}
      <div className="mt-3 flex justify-center gap-1 rounded-xl bg-surface-2 p-1">
        {RANGES.map((rg) => {
          const on = range === rg.key;
          return (
            <button
              key={rg.key}
              type="button"
              onClick={() => setRange(rg.key)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-extrabold transition-colors ${
                on ? "bg-brand text-ink" : "text-muted hover:text-fg"
              }`}
            >
              {rg.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
