// A distinct accent color per category, so each question type is recognizable
// at a glance (on the chip + a strip on the card). Categories now store their
// own `color` (admin-chosen); when absent we fall back to this by-id palette so
// nothing ever renders colorless.
export const CATEGORY_PALETTE = [
  "#FB923C", // orange
  "#F472B6", // pink
  "#38BDF8", // sky
  "#34D399", // green
  "#A3E635", // lime
  "#F87171", // red
  "#A78BFA", // violet
  "#60A5FA", // blue
  "#FBBF24", // amber
];

/** Accent for a category. Prefers the stored color; else the by-id palette. */
export function categoryColor(categoryId: number, stored?: string | null): string {
  if (stored) return stored;
  if (!categoryId || categoryId < 1) return "#94A1C2";
  return CATEGORY_PALETTE[(categoryId - 1) % CATEGORY_PALETTE.length];
}

/** Hex helpers for translucent fills/borders derived from the accent. */
export function categoryTones(categoryId: number, stored?: string | null) {
  const c = categoryColor(categoryId, stored);
  return { color: c, bg: `${c}1A`, border: `${c}40` };
}
