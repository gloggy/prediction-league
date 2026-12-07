"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { tradeAction, likeQuestionAction } from "@/app/actions";
import { closesAtHe } from "@/lib/time";
import { categoryColor as paletteColor } from "@/lib/category-style";
import { TRADE_FEE_RATE } from "@/lib/constants";
import { lmsrTradeCost } from "@/lib/lmsr";
import type { MarketBetDetail } from "@/lib/data";
import { CategoryChip } from "./CategoryChip";
import { SubmitButton } from "./SubmitButton";
import { Avatar } from "./Avatar";
import { Checkel } from "./Checkel";

interface StateOption { id: string; text_he: string; price: number; shares: number }

function ago(iso: string): string {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "עכשיו";
  if (m < 60) return `${m} ד׳`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ש׳`;
  return `${Math.floor(h / 24)} י׳`;
}

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  );
}

// One LMSR market question: each outcome has a live price (= implied
// probability). Buy shares of an outcome you believe in (a winning share
// settles at 1 צ׳קל), or sell shares you hold back to the market maker. A small
// fee applies to every trade. Cost is previewed client-side with the same LMSR
// math the server uses.
export function MarketQuestionCard({
  question,
  categoryName,
  categoryColor,
  state,
  holding,
  balance,
  maxShares,
  reveal,
  hot = false,
  likes = { count: 0, liked: false },
  detail,
  href,
  defaultOpenDetail = false,
  embedded = false,
}: {
  question: { id: string; text_he: string; category_id: number; closes_at: string; options: { id: string; text_he: string }[] };
  categoryName: string;
  categoryColor?: string;
  state: { options: StateOption[]; q: number[]; b: number; boundedLoss: number; traderCount: number };
  holding: Record<string, number>;
  balance: number;
  maxShares: number;
  reveal: boolean; // show prices/percentages (after enough activity)
  hot?: boolean;
  likes?: { count: number; liked: boolean };
  detail: MarketBetDetail;
  href?: string; // if set, the question title links to the full market page
  defaultOpenDetail?: boolean;
  embedded?: boolean; // detail page: hide the meta header/title/detail; just the trade box
}) {
  const defaultBuyShares = Math.max(1, Math.min(10, maxShares));
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [selected, setSelected] = useState<string>("");
  const [shares, setShares] = useState(defaultBuyShares);
  const [showDetail, setShowDetail] = useState(defaultOpenDetail);
  const [liked, setLiked] = useState(likes.liked);
  const [likeCount, setLikeCount] = useState(likes.count);
  const [, startLike] = useTransition();

  const accent = categoryColor ?? paletteColor(question.category_id);
  const idx = state.options.findIndex((o) => o.id === selected);
  const held = (id: string) => holding[id] ?? 0;
  const myShares = idx >= 0 ? held(selected) : 0;
  const sellable = side === "sell";
  const capShares = sellable ? Math.min(maxShares, myShares) : maxShares;

  // Cost / proceeds preview (mirrors the server's rounding exactly).
  let quote = 0;
  let fee = 0;
  if (idx >= 0 && shares > 0) {
    const gross = lmsrTradeCost(state.q, idx, sellable ? -shares : shares, state.b);
    if (sellable) {
      const proceeds = Math.max(0, Math.floor(-gross));
      fee = Math.floor(proceeds * TRADE_FEE_RATE);
      quote = proceeds - fee;
    } else {
      const cost = Math.max(1, Math.ceil(gross));
      fee = Math.ceil(cost * TRADE_FEE_RATE);
      quote = cost + fee;
    }
  }
  // Selling dust the AMM prices under a whole צ׳קל is rejected server-side —
  // block it here too, with an explanation instead of a dead button.
  const dustSell = sellable && idx >= 0 && shares >= 1 && quote < 1;
  const canTrade =
    idx >= 0 && shares >= 1 && shares <= capShares &&
    (sellable ? myShares >= shares && quote >= 1 : quote <= balance);

  function toggleLike() {
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    startLike(() => { likeQuestionAction(question.id); });
  }

  function pickSide(s: "buy" | "sell") {
    setSide(s);
    setSelected("");
    setShares(s === "buy" ? defaultBuyShares : 1);
  }

  return (
    <div className={`card relative flex flex-col overflow-hidden p-4 ${embedded ? "lg:max-w-md" : ""}`}>
      {!embedded && <span className="absolute inset-y-0 right-0 w-1.5" style={{ background: accent }} aria-hidden />}

      {!embedded && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <CategoryChip name={categoryName} categoryId={question.category_id} color={categoryColor} />
            {hot && <span className="rounded-full bg-wrong/15 px-2 py-0.5 text-[10px] font-extrabold text-wrong">🔥 חם</span>}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLike}
              aria-label="אהבתי"
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold transition active:scale-95 ${liked ? "text-wrong" : "text-muted hover:text-fg"}`}
            >
              <Heart filled={liked} />
              {likeCount > 0 && <span className="tabular-nums">{likeCount}</span>}
            </button>
            <span className="text-xs font-semibold text-muted">{closesAtHe(question.closes_at)}</span>
          </div>
        </div>
      )}

      {!embedded && (href ? (
        <Link href={href} className="mb-1 text-lg font-extrabold leading-snug transition-colors hover:text-brand">
          {question.text_he} <span className="text-sm text-muted">›</span>
        </Link>
      ) : (
        <h3 className="mb-1 text-lg font-extrabold leading-snug">{question.text_he}</h3>
      ))}
      {!embedded && (
        <p className="mb-3 text-xs text-muted">
          {state.traderCount === 0 ? "עוד לא סחרו — היו הראשונים" : `${state.traderCount} סוחרים`}
        </p>
      )}

      {embedded && <p className="card-head mb-2">קנו או מכרו מניות</p>}

      {/* Outcomes — tap to select for trading. Price = implied probability. */}
      <div className="flex flex-col gap-2">
        {state.options.map((o) => {
          const pct = Math.round(o.price * 100);
          const mine = held(o.id);
          const chosen = selected === o.id;
          const selectable = sellable ? mine > 0 : true;
          return (
            <button
              key={o.id}
              type="button"
              disabled={!selectable}
              onClick={() => selectable && setSelected(o.id)}
              className={`relative flex items-center justify-between gap-2 overflow-hidden rounded-button border px-4 py-3 text-start font-bold transition-[transform,box-shadow,border-color,background-color] duration-100 ${
                chosen ? "border-brand bg-brand/10" : "border-line bg-surface-2"
              } ${selectable ? "shadow-press hover:border-brand/60 active:translate-y-[2px] active:shadow-none" : "cursor-not-allowed opacity-50"}`}
            >
              {reveal && <span className={`absolute inset-y-0 right-0 ${chosen ? "bg-brand/20" : "bg-brand/[0.12]"}`} style={{ width: `${pct}%` }} aria-hidden />}
              <span className="relative z-10 flex items-center gap-2">
                {o.text_he}
                {mine > 0 && <span className="rounded-full bg-brand/15 px-1.5 py-0.5 text-[10px] font-extrabold text-brand">מחזיק {mine}</span>}
              </span>
              <span className={`relative z-10 text-base font-extrabold tabular-nums ${chosen ? "text-brand" : reveal ? "text-fg" : "text-muted"}`}>
                {reveal ? `${pct}%` : "?"}
              </span>
            </button>
          );
        })}
      </div>

      {!reveal && (
        <p className="mt-2 text-center text-xs font-semibold text-muted">המחירים נחשפים אחרי שיתחילו לסחור</p>
      )}

      {/* Buy / Sell trade panel */}
      <div className="mt-3 rounded-xl bg-surface-2 p-3">
        <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg bg-ink/40 p-1 text-sm font-bold">
          <button type="button" onClick={() => pickSide("buy")} className={`rounded-md py-1.5 transition ${side === "buy" ? "bg-correct/20 text-correct" : "text-muted"}`}>קנייה</button>
          <button type="button" onClick={() => pickSide("sell")} className={`rounded-md py-1.5 transition ${side === "sell" ? "bg-wrong/20 text-wrong" : "text-muted"}`}>מכירה</button>
        </div>

        {side === "sell" && Object.values(holding).every((s) => s <= 0) ? (
          <p className="py-1 text-center text-xs text-muted">אין לך פוזיציות למכירה בשאלה הזו.</p>
        ) : (
          <form action={tradeAction} className="flex flex-col gap-2.5">
            <input type="hidden" name="side" value={side} />
            <input type="hidden" name="questionId" value={question.id} />
            <input type="hidden" name="optionId" value={selected} />
            <input type="hidden" name="shares" value={shares} />

            {/* Amount: −/+ stepper + quick picks (no typing needed) */}
            <div className="flex items-center gap-2">
              <div className="flex items-center overflow-hidden rounded-lg border border-line bg-ink/40">
                <button type="button" onClick={() => setShares((s) => Math.max(1, s - 1))} disabled={shares <= 1} className="px-3 py-2 text-lg font-extrabold leading-none text-muted transition-colors hover:text-fg disabled:opacity-30" aria-label="פחות">−</button>
                <input
                  type="number" min={1} max={capShares || 1} step={1} value={shares}
                  onChange={(e) => setShares(Math.max(1, Math.min(capShares || 1, Math.floor(Number(e.target.value) || 1))))}
                  className="w-12 bg-transparent text-center text-sm font-extrabold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                  aria-label="כמות מניות"
                />
                <button type="button" onClick={() => setShares((s) => Math.min(capShares || 1, s + 1))} disabled={shares >= (capShares || 1)} className="px-3 py-2 text-lg font-extrabold leading-none text-muted transition-colors hover:text-fg disabled:opacity-30" aria-label="עוד">+</button>
              </div>
              <span className="text-sm text-muted">מניות</span>
              <div className="ms-auto flex gap-1">
                {[5, 10, 25].filter((n) => n <= (capShares || 1)).map((n) => (
                  <button key={n} type="button" onClick={() => setShares(n)} className={`rounded-md px-2 py-1 text-xs font-bold transition-colors ${shares === n ? "bg-brand/20 text-brand" : "bg-ink/40 text-muted hover:text-fg"}`}>{n}</button>
                ))}
                {(capShares || 0) > 1 && (
                  <button type="button" onClick={() => setShares(capShares)} className={`rounded-md px-2 py-1 text-xs font-bold transition-colors ${shares === capShares ? "bg-brand/20 text-brand" : "bg-ink/40 text-muted hover:text-fg"}`}>מקס</button>
                )}
              </div>
            </div>

            {/* Plain-language cost + payout summary */}
            {idx >= 0 ? (
              <div className="flex flex-col gap-1 rounded-lg bg-ink/40 px-3 py-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted">{side === "buy" ? "תשלמו עכשיו" : "תקבלו עכשיו"}</span>
                  <span className="inline-flex items-center gap-1 font-extrabold">{quote} <Checkel size={13} /></span>
                </div>
                {fee > 0 && (
                  <div className="flex items-center justify-between text-xs text-faint">
                    <span>{side === "buy" ? "מתוכם עמלת מסחר" : "אחרי עמלת מסחר"}</span>
                    <span className="tabular-nums">{side === "buy" ? fee : `−${fee}`}</span>
                  </div>
                )}
                {side === "buy" && (
                  <div className="flex items-center justify-between text-correct">
                    <span>אם צדקתם, תקבלו</span>
                    <span className="inline-flex items-center gap-1 font-extrabold">
                      {shares} <Checkel size={13} />
                      {shares - quote > 0 && (
                        <span className="text-[11px] font-bold text-correct/80">(רווח +{shares - quote})</span>
                      )}
                    </span>
                  </div>
                )}
                {dustSell && (
                  <p className="text-xs font-semibold text-wrong">שווי המכירה קטן מצ׳קל אחד — בחרו יותר מניות.</p>
                )}
              </div>
            ) : (
              <p className="rounded-lg bg-ink/40 px-3 py-2 text-center text-sm font-semibold text-muted">בחרו תוצאה למעלה ⤴</p>
            )}

            <SubmitButton
              disabled={!canTrade}
              pendingText="מבצע…"
              className={`btn-lg w-full disabled:opacity-50 ${side === "buy" ? "btn-brand" : "btn-ghost"}`}
            >
              {idx < 0
                ? "בחרו תוצאה"
                : side === "buy"
                ? <span className="inline-flex items-center gap-1">קנו {shares} · {quote} <Checkel size={14} /></span>
                : <span className="inline-flex items-center gap-1">מכרו {shares} · קבלו {quote} <Checkel size={14} /></span>}
            </SubmitButton>
            <p className="text-center text-[11px] text-faint">
              עמלת מסחר {Math.round(TRADE_FEE_RATE * 100)}% (בעיגול לצ׳קל שלם) · כל מניה מנצחת שווה 1 צ׳קל
            </p>
          </form>
        )}
      </div>

      {/* Detail: rules + top holders + last trades (hidden when embedded —
          the detail page renders those as dedicated sections). */}
      {!embedded && (
      <>
      <button
        type="button"
        onClick={() => setShowDetail((v) => !v)}
        className="mt-3 inline-flex items-center justify-center gap-1 self-center text-xs font-bold text-muted transition-colors hover:text-fg"
      >
        {showDetail ? "הסתר פרטים" : "פרטים, מחזיקים ועסקאות"}
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${showDetail ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </button>

      {showDetail && (
        <div className="animate-fade-up mt-2 flex flex-col gap-3 rounded-xl bg-surface-2 p-3 text-sm">
          <div className="rounded-lg bg-ink/40 p-2.5 text-xs text-muted">
            💡 האחוז ליד כל תוצאה = כמה כולם בטוחים בה. בחרו צד שאתם מאמינים בו — <span className="font-bold text-fg">אם צדקתם, כל מניה שווה 1 צ׳קל</span>, ואם לא — 0. ככל שיותר בוחרים צד, האחוז שלו עולה. אפשר גם להתחרט ולמכור בכל רגע.
          </div>

          <div>
            <p className="mb-1.5 text-xs font-extrabold text-faint">המחזיקים הגדולים 🏆</p>
            {detail.topHolders.length === 0 ? (
              <p className="text-xs text-muted">עוד לא סחרו — היו הראשונים.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {detail.topHolders.map((t, i) => (
                  <div key={`h${i}`} className="flex items-center gap-2">
                    <Avatar name={t.name} color={t.color} icon={t.icon} size={22} />
                    <span className="min-w-0 flex-1 truncate font-bold"><bdi>{t.name}</bdi></span>
                    {reveal && <span className="truncate text-xs text-muted"><bdi>{t.optionText}</bdi></span>}
                    <span className="shrink-0 font-extrabold tabular-nums">{t.shares} מניות</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-extrabold text-faint">עסקאות אחרונות ⚡</p>
            {detail.lastTrades.length === 0 ? (
              <p className="text-xs text-muted">אין עדיין מסחר.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {detail.lastTrades.map((t, i) => (
                  <div key={`t${i}`} className="flex items-center gap-2">
                    <Avatar name={t.name} color={t.color} icon={t.icon} size={22} />
                    <span className="min-w-0 flex-1 truncate font-bold"><bdi>{t.name}</bdi></span>
                    <span className={`shrink-0 text-[11px] font-extrabold ${t.side === "buy" ? "text-correct" : "text-wrong"}`}>
                      {t.side === "buy" ? "קנה" : "מכר"} {t.shares}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 font-extrabold tabular-nums">
                      {t.coins} <Checkel size={12} />
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-faint">{ago(t.at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
