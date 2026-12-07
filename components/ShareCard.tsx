import { APP_NAME } from "@/lib/constants";

// The result card, rendered as native RTL HTML (NOT satori/next-og). The browser
// does full Unicode bidi, so Hebrew is laid out exactly like everywhere else in
// the app — this is the deliberate "switch of engine" away from the image
// generator, whose bidi output kept reading wrong. Square so it sits in the
// reveal modal and can be screenshotted 1:1 later if we want a share image.
type CardResult = "correct" | "wrong" | "undecided";

const STYLE: Record<CardResult, { accent: string; headline: string; emoji: string }> = {
  correct: { accent: "text-correct", headline: "צדקתי", emoji: "🎯" },
  wrong: { accent: "text-wrong", headline: "טעיתי", emoji: "🙈" },
  undecided: { accent: "text-brand", headline: "ניחשתי", emoji: "🤔" },
};

export function ShareCard({
  result,
  userName,
  questionText,
  pickText,
  correct,
  total,
  leagueName,
}: {
  result: CardResult;
  userName: string;
  questionText: string;
  pickText: string;
  correct: number;
  total: number;
  leagueName: string;
}) {
  const s = STYLE[result];
  return (
    <div
      dir="rtl"
      className="relative flex aspect-square w-full flex-col justify-between overflow-hidden rounded-card border border-line bg-ink p-6 text-right"
    >
      {/* accent glows */}
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand/10 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-brand/5 blur-2xl" />

      {/* top: who + the verdict */}
      <div className="relative flex flex-col">
        <div className="text-sm font-bold text-muted">
          <bdi>{userName}</bdi> ניחש
        </div>
        <div className="mt-1 flex items-center gap-3">
          <div className={`text-5xl font-extrabold leading-none ${s.accent}`}>{s.headline}</div>
          <div className="text-4xl leading-none">{s.emoji}</div>
        </div>
      </div>

      {/* middle: the question + the pick + league stats */}
      <div className="relative flex flex-col gap-2">
        <div className="text-lg font-bold leading-snug text-fg">״{questionText}״</div>
        <div className="text-base font-extrabold text-brand">
          בחרתי: <bdi>{pickText}</bdi>
        </div>
        {total > 0 && (
          <div className="text-sm font-bold text-muted">
            {correct} מתוך {total} בליגה צדקו
          </div>
        )}
      </div>

      {/* bottom: brand (right) + league (left) */}
      <div className="relative flex items-center justify-between border-t border-line pt-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-sm font-extrabold text-ink">
            א
          </div>
          <div className="text-sm font-extrabold text-fg">{APP_NAME}</div>
        </div>
        <div className="max-w-[55%] truncate text-xs font-bold text-muted">
          <bdi>{leagueName}</bdi>
        </div>
      </div>
    </div>
  );
}
