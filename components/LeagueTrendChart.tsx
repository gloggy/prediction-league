import type { LeagueTrendSeries } from "@/lib/data";

// "Race for the lead" — cumulative points of the league's top-5 over the last
// N days. Pure SVG, no chart library (per the no-extra-deps rule). The time axis
// runs left → right (oldest → newest), so it reads naturally even on the RTL
// page; we force `dir="ltr"` on the plot for that reason. Presentational only.
export function LeagueTrendChart({
  labels,
  series,
  days,
}: {
  labels: string[];
  series: LeagueTrendSeries[];
  days: number;
}) {
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.cumulative));

  // Plot geometry (SVG user units). The viewBox scales to the container width.
  const W = 320;
  const H = 168;
  const PADL = 6;
  const PADR = 8;
  const PADT = 10;
  const PADB = 22;
  const plotW = W - PADL - PADR;
  const plotH = H - PADT - PADB;

  const X = (i: number) => PADL + (plotW * i) / Math.max(1, n - 1);
  const Y = (v: number) => PADT + plotH * (1 - v / max);

  // ~5 evenly spaced x-axis ticks (or all, if few days).
  const tickIdx =
    n <= 6
      ? labels.map((_, i) => i)
      : [...new Set([0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round((3 * (n - 1)) / 4), n - 1])];

  const grid = [0, 1, 2, 3]; // 3 bands → 4 lines

  return (
    <section className="card p-4 lg:p-5">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="card-head">📈 מירוץ ההובלה</h2>
        <span className="text-xs font-medium text-faint" dir="ltr">
          {n > 1 ? `${labels[0]} – ${labels[n - 1]}` : labels[0]}
        </span>
      </div>
      <p className="stat-label mb-3">נקודות מצטברות — חמשת המובילים</p>

      {/* Legend (rank order) */}
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {series.map((s) => (
          <span key={s.userId} className="inline-flex items-center gap-1.5 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="max-w-[8rem] truncate font-bold"><bdi>{s.name}</bdi></span>
            <span className="font-extrabold tabular-nums text-muted">{s.points}</span>
          </span>
        ))}
      </div>

      {/* direction:ltr — the page is RTL, which otherwise flips SVG text-anchor
          and pushes the start/end x-axis labels off the canvas. */}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ direction: "ltr" }} className="block w-full" role="img" aria-label="גרף נקודות לאורך זמן">
        {/* horizontal gridlines */}
        {grid.map((g) => {
          const y = PADT + (plotH * g) / 3;
          return (
            <line
              key={g}
              x1={PADL}
              x2={W - PADR}
              y1={y}
              y2={y}
              className="stroke-line"
              strokeWidth={1}
              strokeDasharray="3 4"
            />
          );
        })}

        {/* one polyline per member, plus an end dot */}
        {series.map((s) => {
          const pts = s.cumulative.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
          const lx = X(n - 1);
          const ly = Y(s.cumulative[n - 1]);
          return (
            <g key={s.userId}>
              <title>{`${s.name} · ${s.points} נק׳`}</title>
              <polyline
                points={pts}
                fill="none"
                stroke={s.color}
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={lx} cy={ly} r={3.2} fill={s.color} className="stroke-surface" strokeWidth={1.5} />
            </g>
          );
        })}

        {/* x-axis day labels (end labels anchor inward so they never clip) */}
        {tickIdx.map((i) => (
          <text
            key={i}
            x={X(i)}
            y={H - 6}
            textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
            className="fill-faint"
            style={{ fontSize: 9 }}
          >
            {labels[i]}
          </text>
        ))}
      </svg>
    </section>
  );
}
