"use client";

import { useCallback, useEffect, useState } from "react";
import { Mascot, type MascotPose } from "./Mascot";

// The mascot-led product tour: a spotlight glides between the app's real nav
// items ([data-tour="…"] anchors in AppShell — the same ids exist in both the
// mobile tab bar and the desktop sidebar; the tour picks whichever is visible),
// while the mascot "presents" each screen from a floating bubble. Ends on a
// centered send-off card. Launched from the first-run WelcomeModal or the
// "סיור מודרך" button in /help (via the `amarti-start-tour` window event).
interface TourStep {
  target?: string; // [data-tour] anchor; centered card when absent
  title: string;
  body: string;
  pose: MascotPose;
  emoji: string; // mascot fallback
}

const STEPS: TourStep[] = [
  {
    target: "today",
    title: "השאלות היומיות",
    body: "מסך הבית שלכם: עונים כל יום על השאלות של הליגה — כל ניחוש נכון שווה נקודות, וכל יום שעונים שומר על הרצף 🔥.",
    pose: "point",
    emoji: "🎯",
  },
  {
    target: "league",
    title: "הליגות",
    body: "כאן מתחרים: הטבלה והפודיום קובעים מי הכי חד — וב׳מה הדיבור?׳ מחכים סקרי דעת קהל וקיר הדעות של החבר׳ה.",
    pose: "cheer",
    emoji: "🏆",
  },
  {
    target: "market",
    title: "שוק התחזיות",
    body: "סוחרים בצ׳קלים על תוצאות אמיתיות — ואם צדקתם, כל מניה שווה צ׳קל שלם. צ׳קלים מרוויחים מהמשימות היומיות ומהרצף 🔥.",
    pose: "coin",
    emoji: "📈",
  },
  {
    target: "explore",
    title: "מצטרפים ומזמינים",
    body: "מצטרפים לליגות ציבוריות, או פותחים ליגה משלכם ומזמינים את החבר׳ה בלינק אחד.",
    pose: "think",
    emoji: "🧭",
  },
  {
    target: "profile",
    title: "הפרופיל שלכם",
    body: "רמות ו-XP, תגים, משימות יומיות ששוות צ׳קלים — וכל הסטטיסטיקות שמוכיחות כמה אתם חדים.",
    pose: "win",
    emoji: "⭐",
  },
  {
    title: "זהו — אתם מוכנים! 🎯",
    body: "דקה ביום: עונים, שומרים על הרצף 🔥 ומטפסים בטבלה. ובסוף, כשתצדקו — תגידו לכולם ״אמרתי לכם״.",
    pose: "fire",
    emoji: "🚀",
  },
];

// The visible element for an anchor (mobile tab bar and desktop sidebar both
// carry the id; exactly one is displayed at any width).
function findTarget(name: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

const clamp = (min: number, v: number, max: number) => Math.max(min, Math.min(v, max));

export function GuidedTour({ onClose }: { onClose: () => void }) {
  // Only steps whose anchor actually exists on this screen (resolved on mount,
  // so SSR never touches `document`).
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    setSteps(STEPS.filter((s) => !s.target || findTarget(s.target)));
  }, []);

  const step = steps?.[i];

  const measure = useCallback(() => {
    if (!step?.target) {
      setBox(null);
      return;
    }
    const el = findTarget(step.target);
    if (!el) {
      setBox(null);
      return;
    }
    // Union the anchor with its descendants: the mobile "שאלות" center tab is a
    // raised circle pulled above the link's own box with a negative margin —
    // the link rect alone would leave its top half in the dark.
    const r = el.getBoundingClientRect();
    let top = r.top, left = r.left, right = r.right, bottom = r.bottom;
    for (const child of Array.from(el.querySelectorAll<HTMLElement>("*"))) {
      const c = child.getBoundingClientRect();
      if (!c.width || !c.height) continue;
      if (c.top < top) top = c.top;
      if (c.left < left) left = c.left;
      if (c.right > right) right = c.right;
      if (c.bottom > bottom) bottom = c.bottom;
    }
    const pad = 6;
    setBox({ top: top - pad, left: left - pad, width: right - left + pad * 2, height: bottom - top + pad * 2 });
  }, [step]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  // No page scrolling under the overlay.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const finish = useCallback(() => {
    try {
      localStorage.setItem("amarti_tour_done", "1");
    } catch {}
    onClose();
  }, [onClose]);

  // Esc bails out anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  // No anchors at all (shouldn't happen, but never trap the user in an empty
  // overlay) — close from an effect, not mid-render.
  useEffect(() => {
    if (steps && steps.length === 0) finish();
  }, [steps, finish]);

  if (!steps || !step) return null;

  const last = i === steps.length - 1;
  const next = () => (last ? finish() : setI(i + 1));

  // The bubble: a fixed-width card centered on the anchor, clamped to the
  // viewport, above or below it depending on which half of the screen it's in.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(vw - 24, 360);
  let cardStyle: React.CSSProperties;
  if (box) {
    const left = clamp(12, box.left + box.width / 2 - cardW / 2, vw - cardW - 12);
    const below = box.top + box.height / 2 < vh / 2;
    cardStyle = below
      ? { top: box.top + box.height + 14, left, width: cardW }
      : { bottom: vh - box.top + 14, left, width: cardW };
  } else {
    cardStyle = { top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: cardW };
  }

  const dots = (
    <div className="flex min-w-0 shrink items-center gap-1 overflow-hidden" aria-hidden>
      {steps.map((_, j) => (
        <span
          key={j}
          className={`h-1.5 shrink-0 rounded-full transition-all duration-300 ${j === i ? "w-5 bg-brand" : "w-1.5 bg-line-2"}`}
        />
      ))}
    </div>
  );

  const controls = (
    <div className="mt-3 flex items-center justify-between gap-3">
      {dots}
      <div className="flex shrink-0 items-center gap-2">
        {i > 0 && (
          <button type="button" onClick={() => setI(i - 1)} className="btn-ghost btn-sm">
            הקודם
          </button>
        )}
        <button type="button" onClick={next} className="btn-brand btn-sm">
          {last ? "מתחילים! 🎯" : "הבא ›"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="סיור מודרך">
      {/* Dimmer: a transparent spotlight over the anchor (the dark wash is its
          outer box-shadow), gliding between steps; plain wash on center steps. */}
      {box ? (
        <div
          className="tour-spot fixed z-[91] rounded-2xl transition-[top,left,width,height] duration-300 ease-out"
          style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
        />
      ) : (
        <div className="fixed inset-0 z-[91] bg-ink/85" />
      )}

      <button
        type="button"
        onClick={finish}
        className="chip fixed start-4 top-[max(env(safe-area-inset-top),0.9rem)] z-[93] !bg-surface/90 backdrop-blur transition-colors hover:text-fg"
      >
        דלגו על הסיור ✕
      </button>

      {box ? (
        <div key={i} className="animate-pop-in fixed z-[92]" style={cardStyle}>
          <div className="card relative flex gap-3 p-4 pt-5 shadow-pop ring-1 ring-line-2">
            <Mascot
              pose={step.pose}
              size={72}
              fallbackEmoji={step.emoji}
              className="-mt-9 shrink-0 drop-shadow-[0_10px_22px_rgba(255,178,46,0.28)]"
            />
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-extrabold">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
              {controls}
            </div>
          </div>
        </div>
      ) : (
        // Centered finale — a flex overlay does the centering. (Using
        // left/top + translate(-50%,-50%) breaks here: animate-pop-in animates
        // `transform: scale()` with fill-mode both, which overrides the
        // centering translate and shoves the card off the bottom-right.)
        <div key={i} className="fixed inset-0 z-[92] flex items-center justify-center overflow-y-auto p-4">
          <div className="card animate-pop-in relative flex w-full max-w-sm flex-col items-center p-6 text-center shadow-pop ring-1 ring-line-2">
            <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-36 w-36 rounded-full bg-brand/15 blur-2xl" />
            <Mascot
              pose={step.pose}
              size={132}
              float
              fallbackEmoji={step.emoji}
              className="drop-shadow-[0_14px_30px_rgba(255,178,46,0.2)]"
            />
            <h3 className="mt-2 text-xl font-extrabold">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.body}</p>
            <div className="mt-4 w-full">{controls}</div>
          </div>
        </div>
      )}
    </div>
  );
}
