import { groupCategories } from "@/lib/category-groups";

interface Cat { id: number; name_he: string; slug: string; color?: string }

// Compact grouped <select> — one <optgroup> per theme row. Used for inline
// category edits in the admin question list, where the full chip chooser would
// be too tall. Server-renderable; drop it straight into a server-action <form>.
export function CategorySelect({
  categories,
  name = "category_id",
  defaultValue,
  className = "input",
  placeholder = "בחר קטגוריה",
}: {
  categories: Cat[];
  name?: string;
  defaultValue?: number;
  className?: string;
  placeholder?: string;
}) {
  const groups = groupCategories(categories);
  return (
    <select className={className} name={name} required defaultValue={defaultValue ?? ""}>
      <option value="" disabled>{placeholder}</option>
      {groups.map((g) => (
        <optgroup key={g.key} label={g.label}>
          {g.items.map((c) => (
            <option key={c.id} value={c.id} className="bg-surface">{c.name_he}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
