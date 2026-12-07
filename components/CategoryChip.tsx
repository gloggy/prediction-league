import { categoryTones } from "@/lib/category-style";

// Category tag. Names may be Latin ("NBA") inside RTL text, so isolate with bdi.
// Takes the category's accent — the stored `color` if provided, otherwise the
// by-id palette via `categoryId`.
export function CategoryChip({
  name,
  categoryId,
  color,
}: {
  name: string;
  categoryId?: number;
  color?: string;
}) {
  if (categoryId || color) {
    const t = categoryTones(categoryId ?? 0, color);
    return (
      <span
        className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold"
        style={{ color: t.color, backgroundColor: t.bg, borderColor: t.border }}
      >
        <bdi>{name}</bdi>
      </span>
    );
  }
  return (
    <span className="chip">
      <bdi>{name}</bdi>
    </span>
  );
}
