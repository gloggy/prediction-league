import { Tabs } from "./Tabs";

// The league screen's three views — "הטבלה" (standings: this week + all-time),
// "מה הדיבור" (the league's opinion polls + free-text wall; the daily questions
// live on /today), and "פירוט הליגה" (stats + the leadership trend + categories
// + members). Delegates to Tabs.
export function LeagueTabs({
  table,
  talk,
  details,
  initial = 0,
}: {
  table: React.ReactNode;
  talk: React.ReactNode;
  details: React.ReactNode;
  initial?: number;
}) {
  return (
    <Tabs
      initial={initial}
      tabs={[
        { label: "🏆 הטבלה", content: table },
        { label: "📣 מה הדיבור", content: talk },
        { label: "📊 פירוט הליגה", content: details },
      ]}
    />
  );
}
