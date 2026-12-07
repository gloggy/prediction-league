"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { LevelBadge } from "./LevelBadge";
import { ReportButton } from "./ReportButton";
import { postCommentAction, hideCommentAction } from "@/app/actions";
import { timeAgoHe } from "@/lib/time";
import type { QuestionCommentView } from "@/lib/data";

const MAX = 280;

const ERR: Record<string, string> = {
  profanity: "התגובה נחסמה — נמצאה שפה לא הולמת. נסחו מחדש 🙏",
  too_long: `התגובה ארוכה מדי (עד ${MAX} תווים).`,
  empty: "כתבו משהו קצר.",
  forbidden: "לא ניתן להגיב כרגע.",
  db: "משהו השתבש — נסו שוב.",
};

// Comments on a שוק התחזיות bet — a clean chronological thread (newest first)
// with a composer. Reuses the shared moderation + report flow.
export function QuestionComments({
  questionId,
  comments,
  canModerate = false,
}: {
  questionId: string;
  comments: QuestionCommentView[];
  canModerate?: boolean; // admin → can remove anyone's comment (authors can remove their own)
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [, startMod] = useTransition();

  const submit = () => {
    const text = body.trim();
    if (text.length < 2) { setErr(ERR.empty); return; }
    setErr(null);
    start(async () => {
      const res = await postCommentAction(questionId, text);
      if (res.ok) { setBody(""); router.refresh(); }
      else setErr(ERR[res.error ?? "db"] ?? ERR.db);
    });
  };

  const remove = (id: string) => {
    if (typeof window !== "undefined" && !window.confirm("להסיר את התגובה?")) return;
    startMod(async () => { await hideCommentAction(id, questionId); router.refresh(); });
  };

  return (
    <section className="card p-4 lg:p-5">
      <h2 className="card-head mb-3">💬 תגובות{comments.length > 0 && <span className="ms-1 text-muted">({comments.length})</span>}</h2>

      {/* Composer */}
      <div className="flex flex-col gap-2">
        <textarea
          value={body}
          onChange={(e) => { setBody(e.target.value.slice(0, MAX)); if (err) setErr(null); }}
          rows={2}
          maxLength={MAX}
          placeholder="מה דעתכם? הסבירו למה תצביעו ככה…"
          className="input w-full resize-none"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs tabular-nums text-faint">{body.length}/{MAX}</span>
          <button
            type="button"
            className="btn-brand btn-sm disabled:opacity-50"
            disabled={pending || body.trim().length < 2}
            onClick={submit}
          >
            {pending ? "שולח…" : "הגב"}
          </button>
        </div>
        {err && <p className="text-sm font-bold text-wrong">{err}</p>}
      </div>

      {/* Thread */}
      {comments.length === 0 ? (
        <p className="mt-4 text-center text-sm text-muted">היו הראשונים להגיב 💬</p>
      ) : (
        <div className="mt-4 flex flex-col divide-y divide-line">
          {comments.map((c) => (
            <div key={c.id} className="py-3 first:pt-0 last:pb-0">
              <div className="mb-1.5 flex items-start gap-2.5">
                <Avatar name={c.authorName} color={c.authorColor} icon={c.authorIcon} size={28} />
                {/* Polymarket-style: name + level + the author's position pill inline. */}
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span className="text-sm font-bold"><bdi>{c.authorName}</bdi>{c.isMine && " (אתה)"}</span>
                  <LevelBadge level={c.authorLevel} />
                  {c.position && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-correct/15 px-2 py-0.5 text-[11px] font-extrabold text-correct"
                      title={`${c.position.shares} מניות`}
                    >
                      📈 <bdi>{c.position.optionText}</bdi>{c.position.coins > 0 && <> · {c.position.coins} 🪙</>}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="whitespace-nowrap text-[11px] text-faint">{timeAgoHe(c.createdAt)}</span>
                  {!c.isMine && <ReportButton kind="comment" id={c.id} label={c.body} compact />}
                  {(c.isMine || canModerate) && (
                    <button
                      type="button"
                      onClick={() => remove(c.id)}
                      className="text-[11px] font-bold text-faint transition-colors hover:text-wrong"
                      title="הסר תגובה"
                    >
                      הסר
                    </button>
                  )}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-[15px] leading-snug ps-10"><bdi>{c.body}</bdi></p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
