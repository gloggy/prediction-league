"use client";

import { useRouter } from "next/navigation";

// The current league name — a real dropdown when the user is in more than one
// league. `mode` controls where switching navigates: the daily view or the
// league view (so it works in both headers).
export function LeagueSwitcher({
  leagues,
  currentId,
  mode = "today",
}: {
  leagues: { id: string; name: string }[];
  currentId: string;
  mode?: "today" | "league";
}) {
  const router = useRouter();
  const current = leagues.find((l) => l.id === currentId);
  const go = (id: string) =>
    router.push(mode === "league" ? `/league/${id}` : `/today?league=${id}`);

  if (leagues.length <= 1) {
    return <span className="block min-w-0 max-w-[44vw] truncate text-lg font-extrabold lg:max-w-xs">{current?.name}</span>;
  }

  return (
    <div className="relative inline-flex items-center">
      <select
        value={currentId}
        onChange={(e) => go(e.target.value)}
        className="max-w-[44vw] cursor-pointer appearance-none truncate rounded-xl border border-line bg-surface-2 py-1.5 pe-8 ps-3 text-lg font-extrabold text-fg outline-none transition-colors hover:border-line-2 lg:max-w-xs"
        aria-label="בחר ליגה"
      >
        {leagues.map((l) => (
          <option key={l.id} value={l.id} className="bg-surface text-fg">
            {l.name}
          </option>
        ))}
      </select>
      <svg
        className="pointer-events-none absolute end-2.5 h-4 w-4 text-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}
