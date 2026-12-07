import { Avatar } from "./Avatar";

// Static, presentational mock of the real game screen, framed like a device.
// Used as the landing hero centerpiece — authentic product, no data/logic.
const ROWS = [
  { r: 1, n: "דני", p: 240, c: "#FBBF24", me: false },
  { r: 2, n: "נועה", p: 215, c: "#F472B6", me: false },
  { r: 3, n: "אתה", p: 190, c: "#60A5FA", me: true },
];

export function AppPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem]">
      <div aria-hidden className="absolute -inset-5 rounded-[2.5rem] bg-brand/10 blur-2xl" />

      <div className="relative rounded-[1.9rem] border border-line-2 bg-surface p-3 shadow-pop">
        <div className="rounded-[1.5rem] border border-line bg-ink/40 p-3">
          {/* status bar */}
          <div className="mb-3 flex items-center justify-between px-1">
            <span className="flex items-center gap-1.5 text-xs font-extrabold">
              <span className="h-2 w-2 rounded-full bg-brand" /> ניחושים
            </span>
            <span className="rounded-full border border-brand/25 bg-brand/10 px-2 py-0.5 text-[10px] font-extrabold text-brand">
              🔥 12
            </span>
          </div>

          {/* question card */}
          <div className="rounded-card border border-line bg-surface p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                style={{ color: "#FB923C", backgroundColor: "rgba(251,146,60,.12)", borderColor: "rgba(251,146,60,.3)" }}
              >
                כדורגל
              </span>
              <span className="text-[10px] font-semibold text-muted">נסגר בעוד שעתיים</span>
            </div>
            <p className="text-sm font-extrabold">מי ייקח את הדרבי בשבת?</p>
            <div className="mt-2.5 space-y-1.5">
              <div className="relative overflow-hidden rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs font-bold">
                <div className="absolute inset-y-0 right-0 bg-brand/15" style={{ width: "62%" }} aria-hidden />
                <span className="relative flex justify-between"><span>הפועל</span><span className="text-brand">62%</span></span>
              </div>
              <div className="relative overflow-hidden rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs font-bold">
                <div className="absolute inset-y-0 right-0 bg-info/15" style={{ width: "38%" }} aria-hidden />
                <span className="relative flex justify-between"><span>מכבי</span><span className="text-muted">38%</span></span>
              </div>
            </div>
          </div>

          {/* mini leaderboard */}
          <div className="mt-3 rounded-card border border-line bg-surface p-3">
            <p className="eyebrow mb-2">טבלת הליגה</p>
            <div className="flex flex-col gap-2">
              {ROWS.map((row) => (
                <div key={row.r} className={`flex items-center gap-2 ${row.me ? "rounded-lg bg-brand/[0.07] px-1.5 py-1" : "px-1.5"}`}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold ${row.r === 1 ? "bg-brand text-ink" : "text-muted"}`}>
                    {row.r}
                  </span>
                  <Avatar name={row.n} color={row.c} size={22} />
                  <span className={`flex-1 text-xs font-bold ${row.me ? "text-brand" : ""}`}>
                    {row.n}{row.me && " (אתה)"}
                  </span>
                  <span className="text-xs font-extrabold tabular-nums">{row.p}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
