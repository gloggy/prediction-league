import { voteAction } from "@/app/actions";
import { closesAtHe } from "@/lib/time";
import { categoryColor as paletteColor } from "@/lib/category-style";
import { CategoryChip } from "./CategoryChip";
import { SubmitButton } from "./SubmitButton";
import { ReportButton } from "./ReportButton";
import { IconCheck } from "./icons";
import type { ReactNode } from "react";
import type { Question, Vote } from "@/lib/types";

// A single open question on /today. Shows answer buttons, or — once the user
// has voted — their locked-in choice. No vote-distribution reveal (that's the
// share card's job after resolution).
export function QuestionCard({
  question,
  categoryName,
  categoryColor,
  userVote,
  leagueId,
  voterCount = 0,
  memberCount = 0,
  distribution,
  voteNext,
  headerExtra,
  tags = [],
}: {
  question: Question;
  categoryName: string;
  categoryColor?: string; // stored category accent (falls back to palette by id)
  userVote?: Vote;
  leagueId: string;
  voterCount?: number; // members who already voted (social proof)
  memberCount?: number;
  distribution?: { optionId: string; count: number }[]; // global per-option counts (opinion polls)
  voteNext?: string; // where voteAction returns after a vote (defaults to /today)
  headerExtra?: ReactNode; // optional control in the header end (e.g. manager delete)
  tags?: string[]; // extra category tags beyond the primary (migration 0019)
}) {
  // Social pressure: friends are present. Counts only, never who picked what.
  const others = voterCount - (userVote ? 1 : 0);
  const accent = categoryColor ?? paletteColor(question.category_id);
  // "Opinion" polls (consensus) are just-for-fun — distinct look + a clear note
  // that they don't affect the ranking. They never award points.
  const isOpinion = question.resolution === "consensus";
  // After voting on an opinion poll, reveal the live split of how everyone answered.
  const pollTotal = distribution ? distribution.reduce((s, d) => s + d.count, 0) : 0;
  const showPoll = !!userVote && isOpinion && !!distribution;
  return (
    <div className="card card-hover relative flex flex-col overflow-hidden p-4">
      {/* category accent strip on the reading-start (right) edge */}
      <span className="absolute inset-y-0 right-0 w-1.5" style={{ background: isOpinion ? "rgb(var(--info))" : userVote ? "rgb(var(--correct))" : accent }} aria-hidden />
      {isOpinion && (
        <div className="-mx-4 -mt-4 mb-3 flex items-center gap-1.5 border-b border-info/20 bg-info/10 px-4 py-1.5 text-[11px] font-bold text-info">
          💬 שאלת דעת קהל · לא משפיעה על הדירוג
        </div>
      )}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <CategoryChip name={categoryName} categoryId={question.category_id} color={categoryColor} />
          {tags.map((t) => (
            <span key={t} className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-muted">
              <bdi>{t}</bdi>
            </span>
          ))}
          {!!userVote && !isOpinion && (
            <span className="rounded-full bg-correct/15 px-2 py-0.5 text-[10px] font-extrabold text-correct">נענתה ✓</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs font-semibold text-muted">{closesAtHe(question.closes_at)}</span>
          <ReportButton kind="question" id={question.id} label={question.text_he} compact />
          {headerExtra}
        </div>
      </div>

      <h3 className="mb-2 text-[15px] font-extrabold leading-snug">{question.text_he}</h3>

      {!!userVote && !isOpinion && (
        <p className="mb-2 text-[11px] font-bold text-faint">אפשר לשנות את התשובה עד שהשאלה נסגרת ↔</p>
      )}

      {voterCount > 0 && !showPoll && (
        <p className={`mb-3 text-xs font-semibold ${userVote ? "text-muted" : "text-brand"}`}>
          {voterCount} מתוך {memberCount} כבר ניחשו{!userVote && others > 0 ? " — תורך!" : ""}
        </p>
      )}

      <div className="mt-auto flex flex-col gap-2">
        {question.options.map((opt) => {
          const chosen = userVote?.option_id === opt.id;

          // Opinion poll, already voted → show the crowd's split as result bars.
          if (showPoll) {
            const count = distribution!.find((d) => d.optionId === opt.id)?.count ?? 0;
            const pct = pollTotal ? Math.round((count / pollTotal) * 100) : 0;
            return (
              <div
                key={opt.id}
                className={`relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border px-4 py-3 font-bold ${
                  chosen ? "border-info/60 text-fg" : "border-line text-muted"
                }`}
              >
                <span className="absolute inset-y-0 right-0 bg-info/15" style={{ width: `${pct}%` }} aria-hidden />
                <span className="relative z-10 flex min-w-0 items-center gap-1.5">
                  <bdi className="min-w-0 truncate">{opt.text_he}</bdi>
                  {chosen && <IconCheck className="h-4 w-4 shrink-0 text-info" />}
                </span>
                <span className="relative z-10 shrink-0 text-sm font-extrabold tabular-nums">{pct}%</span>
              </div>
            );
          }

          // Scored question — ALWAYS a button, voted or not, so the pick can be
          // CHANGED until the question closes. The current choice is highlighted;
          // tapping a different option re-posts and updates it in place.
          return (
            <form key={opt.id} action={voteAction}>
              <input type="hidden" name="questionId" value={question.id} />
              <input type="hidden" name="leagueId" value={leagueId} />
              <input type="hidden" name="optionId" value={opt.id} />
              {voteNext && <input type="hidden" name="next" value={voteNext} />}
              <SubmitButton
                pendingText="שומר…"
                className={`flex w-full items-center justify-between gap-2 rounded-button border px-4 py-3 text-start font-bold shadow-press transition-[transform,box-shadow,background-color,border-color] duration-100 active:translate-y-[2px] active:shadow-none disabled:opacity-80 ${
                  chosen
                    ? "border-brand/60 bg-brand/10 text-fg"
                    : "border-line bg-surface-2 text-fg hover:border-brand/60 hover:bg-surface-3"
                }`}
              >
                <span className="min-w-0 truncate">{opt.text_he}</span>
                {chosen && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-brand">
                    בחרת <IconCheck className="h-4 w-4" />
                  </span>
                )}
              </SubmitButton>
            </form>
          );
        })}
      </div>
      {showPoll && (
        <p className="mt-2 text-center text-[11px] text-faint">{pollTotal} הצביעו · כך חושב הקהל</p>
      )}
    </div>
  );
}
