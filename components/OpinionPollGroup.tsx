import { QuestionCard } from "./QuestionCard";
import { DeleteOpinionPoll } from "./DeleteOpinionPoll";
import type { Category, Question, Vote } from "@/lib/types";

export interface OpinionItem {
  q: Question;
  vote?: Vote;
  dist: { optionId: string; count: number }[];
}

// One labeled group of opinion polls on the league's "מה הדיבור" tab — used for
// both the league's own polls ("from users") and the category-scoped global
// defaults ("general"). Renders the same horizontal swipe row (RTL) the section
// always used, just with a small heading so the two sources read as distinct.
export function OpinionPollGroup({
  title,
  hint,
  items,
  leagueId,
  memberCount,
  catMap,
  isCreator,
}: {
  title: string;
  hint?: string;
  items: OpinionItem[];
  leagueId: string;
  memberCount: number;
  catMap: Map<number, Category>;
  isCreator: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2">
        <h3 className="text-sm font-extrabold">{title}</h3>
        {hint && <span className="text-[11px] font-semibold text-muted">{hint}</span>}
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3">
        {items.map((x) => (
          <div key={x.q.id} className={`shrink-0 snap-start sm:w-auto ${items.length > 1 ? "w-[82%]" : "w-full"}`}>
            <QuestionCard
              question={x.q}
              categoryName={catMap.get(x.q.category_id)?.name_he ?? ""}
              categoryColor={catMap.get(x.q.category_id)?.color}
              userVote={x.vote}
              leagueId={leagueId}
              memberCount={memberCount}
              distribution={x.dist}
              voteNext={`/league/${leagueId}?qtab=1`}
              tags={(x.q.tag_ids ?? [])
                .filter((id) => id !== x.q.category_id)
                .map((id) => catMap.get(id)?.name_he)
                .filter((n): n is string => !!n)}
              headerExtra={isCreator && x.q.league_id === leagueId ? <DeleteOpinionPoll questionId={x.q.id} /> : undefined}
            />
          </div>
        ))}
      </div>
      {/* Swipe hint: without dots, phones assume there's only one poll. */}
      {items.length > 1 && (
        <div className="mt-1 flex justify-center gap-1.5 sm:hidden" aria-hidden>
          {items.map((x) => (
            <span key={x.q.id} className="h-1.5 w-1.5 rounded-full bg-line-2" />
          ))}
        </div>
      )}
    </div>
  );
}
