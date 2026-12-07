"use client";

import { useState, useTransition } from "react";
import { likeQuestionAction } from "@/app/actions";

// Standalone like toggle for the market detail header (optimistic).
export function LikeButton({ questionId, count, liked }: { questionId: string; count: number; liked: boolean }) {
  const [isLiked, setIsLiked] = useState(liked);
  const [c, setC] = useState(count);
  const [, start] = useTransition();

  function toggle() {
    const next = !isLiked;
    setIsLiked(next);
    setC((x) => Math.max(0, x + (next ? 1 : -1)));
    start(() => { likeQuestionAction(questionId); });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="אהבתי"
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold transition active:scale-95 ${
        isLiked ? "border-wrong/40 text-wrong" : "border-line text-muted hover:text-fg"
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill={isLiked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
      </svg>
      {c > 0 && <span className="tabular-nums">{c}</span>}
    </button>
  );
}
