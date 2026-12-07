import type { Task, UserTasks } from "@/lib/data";
import { claimTasksAction } from "@/app/actions";
import { Checkel } from "./Checkel";

function pct(t: Task) {
  return Math.min(100, Math.round((t.progress / t.target) * 100));
}

// One task. Three clear states, each visually distinct:
//   in progress → emoji icon, progress bar + x/y count
//   ready       → glowing gold row, gift icon, "מוכן לאיסוף"
//   collected   → calm green row, check, no bar (it's done — no leftovers)
function TaskRow({ t }: { t: Task }) {
  const ready = t.done && !t.claimed;
  const p = pct(t);
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
        ready
          ? "border-brand/50 bg-brand/10 shadow-glow"
          : t.claimed
          ? "border-correct/20 bg-correct/[0.05]"
          : "border-line/70 bg-surface-2/40"
      }`}
    >
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl ${
          ready ? "bg-brand/20" : t.claimed ? "bg-correct/15 text-correct" : "bg-surface-3"
        }`}
      >
        {ready ? "🎁" : t.claimed ? "✓" : t.emoji}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className={`min-w-0 flex-1 text-sm font-extrabold leading-snug ${t.claimed ? "text-muted" : ""}`}>{t.title}</p>
          {t.claimed ? (
            <span className="shrink-0 rounded-full bg-correct/15 px-2 py-0.5 text-xs font-extrabold text-correct">נאסף ✓</span>
          ) : (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                ready ? "animate-pulse bg-brand text-ink" : "bg-brand-gradient text-[#0A0E1F]"
              }`}
            >
              +{t.reward} <Checkel size={12} />
            </span>
          )}
        </div>

        {!t.done ? (
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${p}%` }} />
            </div>
            <span className="shrink-0 text-[10px] font-bold tabular-nums text-faint">{t.progress}/{t.target}</span>
          </div>
        ) : (
          <p className={`mt-0.5 text-[11px] font-bold ${ready ? "text-brand" : "text-correct"}`}>
            {ready ? "מוכן לאיסוף — אספו למעלה 👆" : "הושלם ונאסף"}
          </p>
        )}
      </div>
    </div>
  );
}

function TaskList({ title, emoji, hint, tasks }: { title: string; emoji: string; hint: string; tasks: Task[] }) {
  const done = tasks.filter((t) => t.done).length;
  const allDone = done === tasks.length && tasks.length > 0;
  return (
    <section className="card p-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="card-head">{emoji} {title}</h2>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
            allDone ? "bg-correct/15 text-correct" : "bg-surface-2 text-muted"
          }`}
        >
          {allDone && "✓ "}{done}/{tasks.length}
        </span>
      </div>
      <p className="mb-2.5 text-[11px] text-faint">{hint}</p>
      {/* Overall progress for the list */}
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div
          className={`h-full rounded-full transition-all ${allDone ? "bg-correct" : "bg-brand-gradient"}`}
          style={{ width: `${tasks.length ? Math.round((done / tasks.length) * 100) : 0}%` }}
        />
      </div>
      <div className="flex flex-col gap-2">
        {tasks.map((t) => <TaskRow key={t.id} t={t} />)}
      </div>
    </section>
  );
}

// Daily + weekly task checklists with a prominent collect-rewards hero.
export function TasksView({ tasks }: { tasks: UserTasks }) {
  return (
    <div className="flex flex-col gap-4">
      {tasks.collectable > 0 ? (
        <form action={claimTasksAction} className="card relative overflow-hidden border-brand/30 bg-brand/10 p-4 text-center">
          <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-brand/15 blur-2xl" />
          <p className="relative text-sm font-bold text-muted">השלמתם משימות! מחכים לכם</p>
          <p className="relative mt-1 inline-flex items-center justify-center gap-1.5 text-3xl font-extrabold tabular-nums text-brand">
            {tasks.collectable} <Checkel size={26} />
          </p>
          <button type="submit" className="btn-brand btn-lg relative mt-3 w-full">אספו את הצ׳קלים 🎉</button>
        </form>
      ) : (
        <div className="card flex items-center gap-3 p-4">
          <span className="text-2xl" aria-hidden>🎯</span>
          <p className="text-sm text-muted">
            השלימו משימות יומיות ושבועיות כדי לצבור <span className="font-bold text-fg">צ׳קלים</span>. הן מתאפסות כל יום / שבוע.
          </p>
        </div>
      )}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
        <TaskList title="משימות יומיות" emoji="☀️" hint="מתאפסות כל לילה בחצות" tasks={tasks.daily} />
        <TaskList title="משימות שבועיות" emoji="🗓️" hint="מתאפסות בתחילת כל שבוע" tasks={tasks.weekly} />
      </div>
    </div>
  );
}
