"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mascot } from "./Mascot";
import { GuidedTour } from "./GuidedTour";

// First-run welcome — the mascot greets new users and offers a short guided
// tour of the app (GuidedTour). Shown once per browser (localStorage), so a
// returning user never sees it again; the tour itself can be replayed any time
// from /help via the `amarti-start-tour` window event. Mounted globally in
// AppShell so it appears on whatever screen they enter on.
export function WelcomeModal() {
  const [stage, setStage] = useState<"welcome" | "tour" | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("amarti_welcome_seen") !== "1") setStage("welcome");
    } catch {}
    const start = () => setStage("tour");
    window.addEventListener("amarti-start-tour", start);
    return () => window.removeEventListener("amarti-start-tour", start);
  }, []);

  function markSeen() {
    try {
      localStorage.setItem("amarti_welcome_seen", "1");
    } catch {}
  }

  if (stage === "tour") return <GuidedTour onClose={() => setStage(null)} />;
  if (stage !== "welcome") return null;

  const dismiss = () => {
    markSeen();
    setStage(null);
  };
  const startTour = () => {
    markSeen();
    setStage("tour");
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
      onClick={dismiss}
    >
      <div
        className="card animate-pop-in relative max-h-[92dvh] w-full max-w-md overflow-y-auto overflow-x-hidden p-6 text-center shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-brand/15 blur-2xl" />
        <button
          type="button"
          onClick={dismiss}
          aria-label="סגור"
          className="absolute end-3 top-3 text-muted transition-colors hover:text-fg"
        >
          ✕
        </button>

        <div className="relative flex justify-center">
          <Mascot pose="wave" size={130} float fallbackEmoji="👑" className="drop-shadow-[0_14px_30px_rgba(255,178,46,0.22)]" />
        </div>
        <h2 className="relative mt-1 text-2xl font-extrabold lg:text-3xl">ברוכים הבאים לאמרתי לכם</h2>
        <p className="relative mt-2 text-sm leading-relaxed text-muted">
          משחק הניחושים של החבר׳ה. עונים על תחזיות יומיות — כל ניחוש נכון שווה{" "}
          <span className="font-bold text-fg">נקודות</span> שמטפסות אתכם בטבלה. בדרך צוברים{" "}
          <span className="font-bold text-fg">צ׳קלים</span> ממשימות ומרצף 🔥, ומשחקים בהם בשוק התחזיות.
        </p>
        <p className="relative mt-2 text-sm font-bold text-brand">דקה ביום — ומגלים מי הכי חד 🎯</p>

        <div className="relative mt-5 flex flex-col gap-2">
          <button type="button" onClick={startTour} className="btn-brand btn-lg w-full">
            🚀 קחו אותי לסיור קצר
          </button>
          <button type="button" onClick={dismiss} className="btn-ghost w-full">
            אני אסתדר, תנו לשחק ›
          </button>
          <Link href="/help" onClick={dismiss} className="text-sm font-bold text-muted underline-offset-2 hover:text-fg hover:underline">
            איך זה עובד?
          </Link>
        </div>
      </div>
    </div>
  );
}
