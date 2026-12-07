"use client";

import { useState } from "react";
import { MIN_CATEGORIES, MAX_CATEGORIES } from "@/lib/constants";
import { groupCategories } from "@/lib/category-groups";
import { categoryColor } from "@/lib/category-style";

interface PickerCategory {
  id: number;
  name_he: string;
  slug: string;
  color?: string;
}

// Pick 3-6 categories. Categories are shown in logical theme rows (ספורט,
// כלכלה, …) for easier scanning. Renders hidden <input name="cat"> values so it
// can live inside a server-action <form>. Enforces the max in the UI (min + max
// also enforced server-side in createLeague/updateLeague).
export function CategoryPicker({
  categories,
  initial = [],
  disabled = false,
  onCountChange,
  presets = [],
  collapsedRows = false,
}: {
  categories: PickerCategory[];
  initial?: number[];
  disabled?: boolean;
  onCountChange?: (count: number) => void; // lets a parent form gate its submit
  presets?: { label: string; emoji?: string; ids: number[] }[]; // one-tap bundles
  collapsedRows?: boolean; // show only a few chips per row + a "show all" toggle
}) {
  const [selected, setSelected] = useState<number[]>(initial);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const groups = groupCategories(categories);
  const ROW_LIMIT = 4;

  function toggle(id: number) {
    if (disabled) return;
    const next = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : selected.length >= MAX_CATEGORIES
      ? selected
      : [...selected, id];
    setSelected(next);
    onCountChange?.(next.length);
  }

  function applyPreset(ids: number[]) {
    if (disabled) return;
    const next = ids.slice(0, MAX_CATEGORIES);
    setSelected(next);
    onCountChange?.(next.length);
  }

  function setsEqual(a: number[], b: number[]) {
    return a.length === b.length && a.every((x) => b.includes(x));
  }

  return (
    <div>
      {presets.length > 0 && (
        <div className="mb-4">
          <p className="eyebrow mb-1.5">סטים מומלצים — בחירה בלחיצה</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => {
              const active = setsEqual(selected, p.ids.slice(0, MAX_CATEGORIES));
              return (
                <button
                  key={p.label}
                  type="button"
                  disabled={disabled || p.ids.length === 0}
                  onClick={() => applyPreset(p.ids)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-bold transition disabled:opacity-40 ${
                    active ? "border-brand bg-brand/15 text-brand" : "border-dashed border-line-2 text-muted hover:border-brand/50 hover:text-fg"
                  }`}
                >
                  {p.emoji && <span aria-hidden>{p.emoji}</span>}
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3.5">
        {groups.map((g) => {
          const expanded = !collapsedRows || expandedRows[g.key];
          let shown = g.items;
          if (collapsedRows && !expanded) {
            const head = g.items.slice(0, ROW_LIMIT);
            const extraSelected = g.items.slice(ROW_LIMIT).filter((c) => selected.includes(c.id));
            shown = [...head, ...extraSelected];
          }
          const hidden = g.items.length - shown.length;
          return (
            <div key={g.key}>
              <p className="eyebrow mb-1.5">{g.label}</p>
              <div className="flex flex-wrap gap-2">
                {shown.map((c) => {
                  const on = selected.includes(c.id);
                  const dot = categoryColor(c.id, c.color);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggle(c.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 font-bold transition disabled:opacity-50 ${
                        on
                          ? "border-brand bg-brand text-ink"
                          : "border-line bg-surface-2 text-fg hover:border-brand/50"
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: on ? "rgba(10,14,31,0.55)" : dot }}
                        aria-hidden
                      />
                      <bdi>{c.name_he}</bdi>
                    </button>
                  );
                })}
                {collapsedRows && hidden > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpandedRows((p) => ({ ...p, [g.key]: true }))}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-2 px-4 py-2 text-sm font-bold text-muted transition hover:border-brand/50 hover:text-fg"
                  >
                    +{hidden} עוד
                  </button>
                )}
                {collapsedRows && expanded && g.items.length > ROW_LIMIT && (
                  <button
                    type="button"
                    onClick={() => setExpandedRows((p) => ({ ...p, [g.key]: false }))}
                    className="inline-flex items-center rounded-full px-3 py-2 text-sm font-bold text-faint transition hover:text-fg"
                  >
                    הסתר
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className={`mt-3 text-sm ${selected.length < MIN_CATEGORIES ? "text-muted" : "text-correct"}`}>
        נבחרו {selected.length} — בחרו בין {MIN_CATEGORIES} ל-{MAX_CATEGORIES}
      </p>
      {selected.map((id) => (
        <input key={id} type="hidden" name="cat" value={id} />
      ))}
    </div>
  );
}
