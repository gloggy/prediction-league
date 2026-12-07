"use client";

import { useEffect, useState, useTransition } from "react";
import { APP_NAME } from "@/lib/constants";
import { dismissResultsAction } from "@/app/actions";
import { Confetti } from "./Confetti";
import { ShareCard } from "./ShareCard";
import { Mascot } from "./Mascot";

export interface RevealItem {
  voteId: string;
  result: "correct" | "wrong";
  questionText: string;
  pickText: string;
  correct: number;
  total: number;
}

// The dopamine moment: a full-screen, auto-opening reveal of results since the
// user's last visit. Correct = confetti + green. Cycles through multiple
// results, each showing the (native-HTML) share card + a WhatsApp share button.
// On the last one it also celebrates the streak and any rank climb. Closing
// marks results seen.
export function ResultReveal({
  items,
  userName,
  inviteCode,
  leagueName,
  streak,
  movement,
}: {
  items: RevealItem[];
  userName: string;
  inviteCode: string;
  leagueName: string;
  streak: number;
  movement: { current: number; delta: number; overtook: string | null } | null;
}) {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(true);
  const [origin, setOrigin] = useState(""); // set after mount to avoid SSR/client mismatch
  const [, start] = useTransition();

  useEffect(() => setOrigin(window.location.origin), []);

  if (!open || items.length === 0) return null;

  const it = items[i];
  const last = i === items.length - 1;
  const correct = it.result === "correct";
  const inviteUrl = `${origin}/join/${inviteCode}`;
  const head = correct ? "צדקת! 🎯" : "הפעם לא 😅";
  // Hebrew goes in the message text itself (WhatsApp renders RTL natively) — no
  // generated image link, which is where the bidi kept breaking.
  const message =
    `${correct ? "צדקתי 🎯" : "טעיתי 😅"} ב"${APP_NAME}"\n` +
    `"${it.questionText}"\n\n` +
    `אני משחק בליגה "${leagueName}". בוא נראה אם אתה יודע יותר טוב:\n` +
    `${inviteUrl}`;
  const waLink = `https://wa.me/?text=${encodeURIComponent(message)}`;

  function close() {
    setOpen(false);
    start(() => {
      dismissResultsAction();
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/95 p-5">
      {correct && <Confetti />}
      {/* Victory wash on a win; the loss stays calm (no wash, no confetti). */}
      {correct && (
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden
          style={{ background: "radial-gradient(60% 45% at 50% 28%, rgb(52 211 153 / .16), transparent 70%)" }}
        />
      )}
      <div className="relative z-[55] flex w-full max-w-sm flex-col items-center gap-4 py-6 text-center">
        <Mascot
          pose={correct ? "cheer" : "sad"}
          size={148}
          className="animate-pop-in drop-shadow-[0_14px_34px_rgba(255,178,46,0.28)]"
        />
        <div
          className={`animate-pop-in text-4xl font-extrabold ${correct ? "text-correct" : "text-fg"}`}
        >
          {head}
        </div>
        {!correct && (
          <p className="-mt-2 animate-fade-up text-sm font-bold text-muted">מחר הזדמנות חדשה — אל תוותרו 💪</p>
        )}

        <ShareCard
          result={it.result}
          userName={userName}
          questionText={it.questionText}
          pickText={it.pickText}
          correct={it.correct}
          total={it.total}
          leagueName={leagueName}
        />

        {last && (streak > 1 || (movement && movement.delta > 0)) && (
          <div className="flex flex-col items-center gap-1">
            {streak > 1 && (
              <div className="text-base font-extrabold text-brand">
                🔥 {streak} ימים ברצף של ניחושים
              </div>
            )}
            {movement && movement.delta > 0 && (
              <div className="text-base font-extrabold text-correct">
                ⬆ עלית למקום {movement.current}
                {movement.overtook ? ` — עקפת את ${movement.overtook}!` : "!"}
              </div>
            )}
          </div>
        )}

        <a href={waLink} target="_blank" rel="noreferrer" className="btn-wa w-full text-lg">
          שתף בוואטסאפ 🟢
        </a>
        <button className="btn-ghost w-full" onClick={() => (last ? close() : setI(i + 1))}>
          {last ? "סגור" : `הבא (${i + 1}/${items.length})`}
        </button>
      </div>
    </div>
  );
}
