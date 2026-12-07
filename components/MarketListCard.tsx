"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { likeQuestionAction } from "@/app/actions";
import { closesAtHe } from "@/lib/time";
import { categoryColor as paletteColor } from "@/lib/category-style";
import type { MarketState } from "@/lib/data";
import { CategoryChip } from "./CategoryChip";
import { Checkel } from "./Checkel";

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  );
}

// Short number: 1234 → "1.2k". Volume can grow large, the card stays compact.
function compact(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(n);
}

// Semicircular "chance" gauge (the Polymarket look): the leading outcome's
// probability as a colored arc with the % inside. Green when likely, gold in
// the middle, red when unlikely.
function ChanceGauge({ pct }: { pct: number }) {
  const tone = pct >= 65 ? "#34D399" : pct >= 35 ? "#FFD23F" : "#F87171";
  return (
    <div className="relative w-[4.5rem] shrink-0" aria-label={`${pct}% סיכוי`}>
      {/* top semicircle arc — extra room below the baseline so the number can
          sit low in the bowl (not crammed against the top of the arc) */}
      <svg viewBox="0 0 84 60" className="block w-full">
        <path d="M 9 40 A 33 33 0 0 1 75 40" fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-surface-3" />
        <path
          d="M 9 40 A 33 33 0 0 1 75 40"
          fill="none"
          stroke={tone}
          strokeWidth="7"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${Math.max(2, pct)} 100`}
        />
      </svg>
      {/* big % low in the bowl, label clearly below */}
      <div className="absolute inset-x-0 bottom-0.5 flex flex-col items-center leading-none">
        <span className="text-[17px] font-extrabold leading-none tabular-nums" style={{ color: tone }}>{pct}%</span>
        <span className="mt-0.5 text-[8px] font-semibold leading-none text-faint">סיכוי</span>
      </div>
    </div>
  );
}

// A compact market card for the list, Polymarket-style: category + tags up top,
// title beside a semicircular chance gauge, then the outcomes — two big
// green/red buttons for a binary market, ranked probability bars for a
// multi-outcome one — and a stats footer (traders · trades · volume → trade).
// Trading itself happens on the market page; every tap leads there.
export function MarketListCard({
  question,
  categoryName,
  categoryColor,
  state,
  likes = { count: 0, liked: false },
  hot = false,
  isNew = false,
  href,
}: {
  question: { id: string; text_he: string; category_id: number; closes_at: string; options: { id: string; text_he: string }[] };
  categoryName: string;
  categoryColor?: string;
  state: MarketState;
  likes?: { count: number; liked: boolean };
  hot?: boolean;
  isNew?: boolean; // opened in the last couple of days → "✨ חדש"
  href: string;
}) {
  const [liked, setLiked] = useState(likes.liked);
  const [likeCount, setLikeCount] = useState(likes.count);
  const [, startLike] = useTransition();

  const accent = categoryColor ?? paletteColor(question.category_id);
  const ranked = [...state.options].sort((a, b) => b.price - a.price);
  const fresh = state.tradeCount === 0; // no trades yet → hide misleading 50/50 prices
  const binary = state.options.length === 2;
  const leadingPct = Math.round((ranked[0]?.price ?? 0) * 100);
  const top = ranked.slice(0, 3);
  const extra = ranked.length - top.length;

  function toggleLike() {
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    startLike(() => { likeQuestionAction(question.id); });
  }

  // Binary outcomes keep the question's own order (כן before לא), tinted like
  // Polymarket's Yes/No: first option green, second red.
  const BIN_TONE = [
    "border-correct/30 bg-correct/10 text-correct hover:bg-correct/15",
    "border-wrong/30 bg-wrong/10 text-wrong hover:bg-wrong/15",
  ];

  return (
    <div className="card card-hover relative flex flex-col gap-2.5 overflow-hidden p-3">
      <span className="absolute inset-y-0 right-0 w-1.5" style={{ background: accent }} aria-hidden />

      {/* Header: category + tags · like + closing time */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <CategoryChip name={categoryName} categoryId={question.category_id} color={categoryColor} />
          {isNew && <span className="shrink-0 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-extrabold text-brand">✨ חדש</span>}
          {hot && <span className="shrink-0 rounded-full bg-wrong/15 px-2 py-0.5 text-[10px] font-extrabold text-wrong">🔥 חם</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleLike}
            aria-label="אהבתי"
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-1 text-xs font-bold transition active:scale-95 ${liked ? "text-wrong" : "text-muted hover:text-fg"}`}
          >
            <Heart filled={liked} />
            {likeCount > 0 && <span className="tabular-nums">{likeCount}</span>}
          </button>
          <span className="whitespace-nowrap text-xs font-semibold text-muted">{closesAtHe(question.closes_at)}</span>
        </div>
      </div>

      {/* Title + chance gauge */}
      <div className="flex items-start justify-between gap-3">
        <Link href={href} className="min-w-0 flex-1 text-sm font-extrabold leading-snug transition-colors hover:text-brand">
          {question.text_he} <span className="text-xs text-muted">›</span>
        </Link>
        {!fresh && <ChanceGauge pct={leadingPct} />}
      </div>

      {/* Outcomes */}
      {binary ? (
        <div className="grid grid-cols-2 gap-2">
          {state.options.map((o, i) => {
            const pct = Math.round(o.price * 100);
            return (
              <Link
                key={o.id}
                href={href}
                className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-center text-sm font-bold transition active:scale-[0.99] ${BIN_TONE[i]}`}
              >
                <bdi className="min-w-0 truncate">{o.text_he}</bdi>
                <span className="shrink-0 font-extrabold tabular-nums">{fresh ? "—" : `${pct}%`}</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <Link href={href} className="flex flex-col gap-2">
          {top.map((o) => {
            const pct = Math.round(o.price * 100);
            return (
              <div
                key={o.id}
                className="relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm font-bold"
              >
                <span className="absolute inset-y-0 right-0" style={{ width: `${fresh ? 0 : pct}%`, background: `${accent}24` }} aria-hidden />
                <span className="relative z-10 min-w-0 truncate"><bdi>{o.text_he}</bdi></span>
                <span className="relative z-10 shrink-0 text-sm font-extrabold tabular-nums text-muted">{fresh ? "—" : `${pct}%`}</span>
              </div>
            );
          })}
          {extra > 0 && <span className="px-1 text-xs font-bold text-muted">ועוד {extra} תוצאות ›</span>}
        </Link>
      )}

      {/* Volume + trade CTA */}
      <div className="flex items-center justify-between gap-2 border-t border-line/70 pt-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">מחזור <span className="tabular-nums text-fg">{compact(state.volume)}</span> <Checkel size={12} /></span>
        <Link href={href} className="btn-brand btn-sm shrink-0 whitespace-nowrap">
          {fresh ? "היו הראשונים" : "סחר"} ›
        </Link>
      </div>
    </div>
  );
}
