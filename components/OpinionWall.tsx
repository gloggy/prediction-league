"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "./Avatar";
import { LevelBadge } from "./LevelBadge";
import { ReportButton } from "./ReportButton";
import { postOpinionAction, reactOpinionAction } from "@/app/actions";
import { timeAgoHe } from "@/lib/time";
import { OPINION_REACTIONS, DEFAULT_REACTION } from "@/lib/reactions";
import type { OpinionPostView } from "@/lib/data";

const MAX = 280;

const POST_ERR: Record<string, string> = {
  profanity: "ההודעה נחסמה — נמצאה שפה לא הולמת. נסחו מחדש 🙏",
  too_long: `ההודעה ארוכה מדי (עד ${MAX} תווים).`,
  empty: "כתבו משהו קצר לפני הפרסום.",
  forbidden: "לא ניתן לפרסם כרגע.",
  db: "משהו השתבש — נסו שוב.",
};

// The league's opinion wall: a composer, the most-liked posts on top, then the
// rest. Likes + posting go through server actions; the list re-fetches on change.
export function OpinionWall({
  leagueId,
  top,
  rest,
}: {
  leagueId: string;
  top: OpinionPostView[];
  rest: OpinionPostView[];
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () => {
    const text = body.trim();
    if (text.length < 2) { setErr(POST_ERR.empty); return; }
    setErr(null);
    start(async () => {
      const res = await postOpinionAction(leagueId, text);
      if (res.ok) { setBody(""); router.refresh(); }
      else setErr(POST_ERR[res.error ?? "db"] ?? POST_ERR.db);
    });
  };

  const empty = top.length === 0 && rest.length === 0;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="section-title">📣 מה הדיבור?</h2>
        <span className="text-xs font-semibold text-muted">דעה / תחושה קצרה</span>
      </div>

      {/* Composer */}
      <div className="card p-4">
        <textarea
          value={body}
          onChange={(e) => { setBody(e.target.value.slice(0, MAX)); if (err) setErr(null); }}
          rows={2}
          maxLength={MAX}
          placeholder="שתפו דעה או תחושה על הליגה, על המשחק, על מי שינצח…"
          className="input w-full resize-none"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs tabular-nums text-faint">{body.length}/{MAX}</span>
          <button
            type="button"
            className="btn-brand btn-sm disabled:opacity-50"
            disabled={pending || body.trim().length < 2}
            onClick={submit}
          >
            {pending ? "מפרסם…" : "פרסם"}
          </button>
        </div>
        {err && <p className="mt-2 text-sm font-bold text-wrong">{err}</p>}
      </div>

      {empty ? (
        <div className="card p-6 text-center text-sm text-muted">
          📣 עדיין שקט כאן — דעה קצרה, תחושת בטן, או נבואה נועזת. החבר׳ה יראו 😉
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {top.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-extrabold text-brand">🔥 הכי אהובים</h3>
              <div className="flex flex-col gap-3">
                {top.map((p) => <PostCard key={p.id} post={p} highlight />)}
              </div>
            </div>
          )}
          {rest.length > 0 && (
            <div>
              {top.length > 0 && <h3 className="mb-2 text-sm font-extrabold text-muted">כל ההודעות</h3>}
              <div className="flex flex-col gap-3">
                {rest.map((p) => <PostCard key={p.id} post={p} />)}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// Optimistic count math: move the viewer's reaction from `old` to `next`.
function applyDelta(reactions: { emoji: string; count: number }[], old: string | null, next: string | null) {
  const m = new Map(reactions.map((r) => [r.emoji, r.count]));
  if (old) m.set(old, (m.get(old) ?? 1) - 1);
  if (next) m.set(next, (m.get(next) ?? 0) + 1);
  return OPINION_REACTIONS.map((emoji) => ({ emoji, count: m.get(emoji) ?? 0 })).filter((r) => r.count > 0);
}

function PostCard({
  post,
  highlight = false,
}: {
  post: OpinionPostView;
  highlight?: boolean;
}) {
  const [reactions, setReactions] = useState(post.reactions);
  const [mine, setMine] = useState<string | null>(post.myReaction);
  const [open, setOpen] = useState(false); // is the full palette revealed?
  const [pending, start] = useTransition();

  const countFor = (emoji: string) => reactions.find((r) => r.emoji === emoji)?.count ?? 0;

  // Tap an emoji: toggle off if it's already yours, else switch to it. Optimistic
  // (no full refresh) — the server reconciles the exact tallies on return.
  const react = (emoji: string) => {
    if (pending) return;
    const old = mine;
    const next = old === emoji ? null : emoji;
    setReactions((rs) => applyDelta(rs, old, next));
    setMine(next);
    setOpen(false); // back to the compact view after choosing
    start(async () => {
      const res = await reactOpinionAction(post.id, emoji);
      setReactions(res.reactions);
      setMine(res.myReaction);
    });
  };

  // Collapsed shows just ❤️ (the default) plus any emoji people already used; the
  // "+" reveals the rest. Expanded shows the whole palette.
  const shown = open
    ? [...OPINION_REACTIONS]
    : OPINION_REACTIONS.filter((e) => e === DEFAULT_REACTION || countFor(e) > 0);
  const hasHidden = shown.length < OPINION_REACTIONS.length;

  return (
    <div className={`card p-4 ${highlight ? "border border-brand/30 bg-brand/[0.04]" : ""}`}>
      <div className="mb-2 flex items-center gap-2.5">
        <Avatar name={post.authorName} color={post.authorColor} icon={post.authorIcon} size={28} />
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="truncate text-sm font-bold"><bdi>{post.authorName}</bdi>{post.isMine && " (אתה)"}</span>
          <LevelBadge level={post.authorLevel} />
        </span>
        <span className="ms-auto shrink-0 whitespace-nowrap text-[11px] text-faint">{timeAgoHe(post.createdAt)}</span>
      </div>

      <p className="whitespace-pre-wrap break-words text-[15px] leading-snug"><bdi>{post.body}</bdi></p>

      {/* Reaction bar — ❤️ by default (+ any reactions already used); the "+"
          reveals the rest. Yours is highlighted; counts show once someone reacts. */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {shown.map((emoji) => {
          const c = countFor(emoji);
          const on = mine === emoji;
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => react(emoji)}
              disabled={pending}
              aria-pressed={on}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-sm leading-none transition-colors disabled:opacity-60 ${
                on ? "border-brand/50 bg-brand/15" : "border-line hover:border-brand/40 hover:bg-surface-2"
              }`}
            >
              <span aria-hidden>{emoji}</span>
              {c > 0 && <span className={`text-xs font-bold tabular-nums ${on ? "text-brand" : "text-muted"}`}>{c}</span>}
            </button>
          );
        })}
        {!open && hasHidden && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="עוד תגובות"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line text-base leading-none text-muted transition-colors hover:border-brand/40 hover:text-fg"
          >
            +
          </button>
        )}
        {open && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="סגור תגובות"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line text-sm leading-none text-muted transition-colors hover:border-line-2 hover:text-fg"
          >
            ✕
          </button>
        )}
        {!post.isMine && (
          <span className="ms-auto">
            <ReportButton kind="opinion" id={post.id} label={post.body} compact />
          </span>
        )}
      </div>
    </div>
  );
}
