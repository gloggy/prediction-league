"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createLeagueOpinionAction } from "@/app/actions";
import { groupCategories } from "@/lib/category-groups";

const ERR: Record<string, string> = {
  profanity: "השאלה או אחת האפשרויות מכילה שפה לא הולמת.",
  short: "השאלה קצרה מדי (לפחות 4 תווים).",
  options: "צריך לפחות 2 אפשרויות.",
  tags: "בחרו לפחות תגית אחת.",
  forbidden: "רק מנהל הליגה יכול להוסיף שאלה.",
  category: "אין קטגוריה זמינה לליגה.",
  db: "משהו השתבש — נסו שוב.",
};

const DURATIONS = [
  { days: 1, label: "יום" },
  { days: 3, label: "3 ימים" },
  { days: 7, label: "שבוע" },
];

const MAX_TAGS = 3;

// Creator-only: add an opinion (consensus) poll to the league. Opens a modal;
// the poll auto-resolves at close to the crowd's pick. Categorizing is two-step:
// pick a theme group (ספורט / כלכלה / …), then tag up to 3 of its categories —
// the first tag doubles as the poll's primary category.
export function AddOpinionPoll({
  leagueId,
  categories,
  defaultCategoryId,
}: {
  leagueId: string;
  categories: { id: number; name: string; slug: string }[];
  defaultCategoryId?: number;
}) {
  const router = useRouter();

  // Theme rows from the shared league-creation grouping (display-only).
  const groups = useMemo(
    () => groupCategories(categories.map((c) => ({ id: c.id, name_he: c.name, slug: c.slug }))),
    [categories],
  );
  const defaultGroupKey =
    groups.find((g) => g.items.some((c) => c.id === defaultCategoryId))?.key ?? groups[0]?.key;
  const defaultTags = defaultCategoryId != null ? [defaultCategoryId] : [];

  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [days, setDays] = useState(3);
  const [groupKey, setGroupKey] = useState<string | undefined>(defaultGroupKey);
  const [tagIds, setTagIds] = useState<number[]>(defaultTags);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const group = groups.find((g) => g.key === groupKey) ?? groups[0];

  // Esc closes, like every other modal.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const reset = () => {
    setText(""); setOptions(["", ""]); setDays(3);
    setGroupKey(defaultGroupKey); setTagIds(defaultTags); setErr(null);
  };

  const pickGroup = (key: string) => {
    if (key === groupKey) return;
    setGroupKey(key);
    setTagIds([]); // tags belong to the chosen group — start fresh
    if (err) setErr(null);
  };

  const toggleTag = (id: number) => {
    setTagIds((t) => (t.includes(id) ? t.filter((x) => x !== id) : t.length < MAX_TAGS ? [...t, id] : t));
    if (err) setErr(null);
  };

  const setOpt = (i: number, v: string) => setOptions((o) => o.map((x, j) => (j === i ? v : x)));
  const addOpt = () => setOptions((o) => (o.length < 4 ? [...o, ""] : o));
  const removeOpt = (i: number) => setOptions((o) => (o.length > 2 ? o.filter((_, j) => j !== i) : o));

  const submit = () => {
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (text.trim().length < 4) { setErr(ERR.short); return; }
    if (opts.length < 2) { setErr(ERR.options); return; }
    if (categories.length > 0 && tagIds.length === 0) { setErr(ERR.tags); return; }
    setErr(null);
    start(async () => {
      const res = await createLeagueOpinionAction(leagueId, text.trim(), opts, days, tagIds);
      if (res.ok) { setOpen(false); reset(); router.refresh(); }
      else setErr(ERR[res.error ?? "db"] ?? ERR.db);
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); reset(); }}
        className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-1 text-xs font-extrabold text-brand transition-colors hover:bg-brand/20"
      >
        ➕ שאלת דעת קהל
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div className="card animate-pop-in relative max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-start" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="סגור"
              className="absolute end-3 top-3 text-muted transition-colors hover:text-fg"
            >
              ✕
            </button>
            <h3 className="font-extrabold">שאלת דעת קהל חדשה</h3>
            <p className="mt-1 text-xs text-muted">השאלה תיפתח לליגה ותיסגר אוטומטית לפי הזמן שתבחרו (התשובה — מה שרוב האנשים בחרו).</p>

            <label className="label mt-4">השאלה</label>
            <input
              className="input w-full"
              value={text}
              onChange={(e) => { setText(e.target.value.slice(0, 120)); if (err) setErr(null); }}
              maxLength={120}
              placeholder="לדוגמה: מי ייקח את האליפות העונה?"
              autoFocus
            />

            {groups.length > 0 && (
              <>
                <label className="label mt-4">נושא</label>
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => pickGroup(g.key)}
                      className={`rounded-full border px-3 py-1.5 text-sm font-bold transition-colors ${
                        g.key === group?.key ? "border-brand bg-brand text-ink" : "border-line text-muted hover:border-line-2 hover:text-fg"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <label className="label mt-4">
                  תגיות <span className="font-normal text-faint">(עד {MAX_TAGS})</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {group?.items.map((c) => {
                    const on = tagIds.includes(c.id);
                    const full = !on && tagIds.length >= MAX_TAGS;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleTag(c.id)}
                        disabled={full}
                        className={`rounded-full border px-3 py-1.5 text-sm font-bold transition-colors disabled:opacity-40 ${
                          on ? "border-brand bg-brand/15 text-brand" : "border-line text-muted hover:border-brand/50 hover:text-fg"
                        }`}
                      >
                        {on ? "✓ " : ""}<bdi>{c.name_he}</bdi>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <label className="label mt-4">אפשרויות</label>
            <div className="flex flex-col gap-2">
              {options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className="input w-full"
                    value={o}
                    onChange={(e) => { setOpt(i, e.target.value.slice(0, 40)); if (err) setErr(null); }}
                    maxLength={40}
                    placeholder={`אפשרות ${i + 1}`}
                  />
                  {options.length > 2 && (
                    <button type="button" onClick={() => removeOpt(i)} className="btn-ghost btn-sm shrink-0" aria-label="הסר אפשרות">✕</button>
                  )}
                </div>
              ))}
              {options.length < 4 && (
                <button type="button" onClick={addOpt} className="self-start text-sm font-bold text-brand">+ הוסף אפשרות</button>
              )}
            </div>

            <label className="label mt-4">למשך</label>
            <div className="flex gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d.days}
                  type="button"
                  onClick={() => setDays(d.days)}
                  className={`flex-1 rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${
                    days === d.days ? "border-brand bg-brand/10 text-brand" : "border-line text-muted hover:border-line-2"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {err && <p className="mt-3 text-sm font-bold text-wrong">{err}</p>}

            <div className="mt-5 flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={() => setOpen(false)}>ביטול</button>
              <button type="button" className="btn-brand flex-1 disabled:opacity-50" disabled={pending} onClick={submit}>
                {pending ? "מפרסם…" : "פרסם שאלה"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
