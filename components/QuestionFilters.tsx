"use client";

import { useRouter } from "next/navigation";
import { groupCategories } from "@/lib/category-groups";

interface Cat { id: number; name_he: string; slug: string; color?: string }

const STATUSES = [
  { id: "", label: "הכל" },
  { id: "escalated", label: "הועבר מהסוכן 🤖" },
  { id: "closed", label: "להכרעה" },
  { id: "open", label: "פתוחות" },
  { id: "draft", label: "טיוטות" },
  { id: "resolved", label: "הוכרעו" },
];

// Admin question filters — status chips + a topic (category) dropdown, so the
// manager can narrow a long list instead of scrolling it. Navigates on change.
export function QuestionFilters({
  categories,
  status,
  cat,
  needsResolution,
}: {
  categories: Cat[];
  status: string;
  cat: number | null;
  needsResolution: number;
}) {
  const router = useRouter();
  const groups = groupCategories(categories);

  const nav = (s: string, c: number | null) => {
    const p = new URLSearchParams({ tab: "questions" });
    if (s) p.set("qstatus", s);
    if (c) p.set("qcat", String(c));
    router.push(`/admin?${p.toString()}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {STATUSES.map((s) => {
        const active = status === s.id;
        const label = s.id === "closed" && needsResolution > 0 ? `${s.label} (${needsResolution})` : s.label;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => nav(s.id, cat)}
            className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${
              active ? "border-brand/40 bg-brand/10 text-brand" : "border-line bg-surface-2 text-muted hover:text-fg"
            }`}
          >
            {label}
          </button>
        );
      })}
      <select
        value={cat ?? ""}
        onChange={(e) => nav(status, e.target.value ? Number(e.target.value) : null)}
        className="input ms-auto w-auto max-w-[11rem] py-1 text-xs"
        aria-label="סנן לפי נושא"
      >
        <option value="">כל הנושאים</option>
        {groups.map((g) => (
          <optgroup key={g.key} label={g.label}>
            {g.items.map((c) => <option key={c.id} value={c.id}>{c.name_he}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
