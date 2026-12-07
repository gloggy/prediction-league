"use client";

import { useState } from "react";
import { groupCategories } from "@/lib/category-groups";
import { categoryColor } from "@/lib/category-style";

interface Cat { id: number; name_he: string; slug: string; color?: string }

// Single-select category chooser with a two-step flow: pick a theme row first
// (ספורט, כלכלה, …), then the specific category in that row. Works inside a
// server-action <form> (renders a hidden input via `name`) or controlled with
// value/onChange inside a client form.
export function CategoryChooser({
  categories,
  name,
  value,
  defaultValue,
  onChange,
  size = "md",
}: {
  categories: Cat[];
  name?: string; // form mode: hidden input name (e.g. "category_id")
  value?: number; // controlled value
  defaultValue?: number; // uncontrolled initial value
  onChange?: (id: number) => void;
  size?: "sm" | "md";
}) {
  const groups = groupCategories(categories);
  const flat = groups.flatMap((g) => g.items);
  const [inner, setInner] = useState<number | undefined>(value ?? defaultValue ?? flat[0]?.id);
  const cur = value ?? inner;
  const curGroupIdx = Math.max(0, groups.findIndex((g) => g.items.some((c) => c.id === cur)));
  const [openIdx, setOpenIdx] = useState(curGroupIdx);

  const pick = (id: number) => {
    setInner(id);
    onChange?.(id);
  };
  const pad = size === "sm" ? "px-3 py-1.5 text-sm" : "px-3.5 py-2";
  const open = groups[openIdx] ?? groups[0];

  return (
    <div className="flex flex-col gap-2">
      {name && <input type="hidden" name={name} value={cur ?? ""} />}

      {/* Step 1 — theme rows */}
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
        {groups.map((g, i) => (
          <button
            key={g.key}
            type="button"
            onClick={() => setOpenIdx(i)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-bold transition-colors ${
              i === openIdx ? "border-brand bg-brand/15 text-brand" : "border-line bg-surface-2 text-muted hover:text-fg"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Step 2 — categories in the open row */}
      <div className="flex flex-wrap gap-1.5">
        {open?.items.map((c) => {
          const on = c.id === cur;
          const dot = categoryColor(c.id, c.color);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => pick(c.id)}
              style={on ? { backgroundColor: `${dot}24`, borderColor: `${dot}80`, color: dot } : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border font-bold transition-colors ${pad} ${
                on ? "" : "border-line bg-surface-2 text-fg hover:border-brand/50"
              }`}
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
              <bdi>{c.name_he}</bdi>
            </button>
          );
        })}
      </div>
    </div>
  );
}
