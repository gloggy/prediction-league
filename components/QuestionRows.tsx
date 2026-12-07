import { QuestionCard } from "./QuestionCard";
import { categoryColor } from "@/lib/category-style";
import type { Question, Vote, Category } from "@/lib/types";

export interface QuestionRowItem {
  q: Question;
  vote?: Vote;
  count: number;
  dist: { optionId: string; count: number }[];
}

// Renders a list of questions as one horizontal snap-scroll row PER category
// (mobile, RTL → swipes right-to-left); each category scrolls independently.
// ≥sm it falls back to a grid. Used on /today (the main "שאלות" screen).
export function QuestionRows({
  items,
  cats,
  leagueId,
  memberCount,
  voteNext,
}: {
  items: QuestionRowItem[];
  cats: Map<number, Category>;
  leagueId: string;
  memberCount: number;
  voteNext?: string; // where voteAction returns to (keeps you on this tab)
}) {
  const groups = new Map<number, QuestionRowItem[]>();
  for (const x of items) {
    const arr = groups.get(x.q.category_id) ?? [];
    arr.push(x);
    groups.set(x.q.category_id, arr);
  }
  const ordered = [...groups.entries()]
    .map(([cid, arr]) => ({
      cid,
      arr: [...arr].sort((a, b) => Date.parse(a.q.closes_at) - Date.parse(b.q.closes_at)),
    }))
    .sort((a, b) => Date.parse(a.arr[0].q.closes_at) - Date.parse(b.arr[0].q.closes_at));

  return (
    <div className="flex flex-col gap-5">
      {ordered.map(({ cid, arr }) => {
        const c = cats.get(cid);
        const color = categoryColor(cid, c?.color);
        return (
          <div key={cid}>
            <div className="mb-2 flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
              <h3 className="text-sm font-extrabold"><bdi>{c?.name_he ?? ""}</bdi></h3>
              <span className="text-xs font-semibold text-muted">{arr.length}</span>
            </div>
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3">
              {arr.map((x) => (
                <div key={x.q.id} className={`shrink-0 snap-start sm:w-auto ${arr.length > 1 ? "w-[82%]" : "w-full"}`}>
                  <QuestionCard
                    question={x.q}
                    categoryName={c?.name_he ?? ""}
                    categoryColor={c?.color}
                    userVote={x.vote}
                    leagueId={leagueId}
                    voterCount={x.count}
                    memberCount={memberCount}
                    distribution={x.dist}
                    voteNext={voteNext}
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
