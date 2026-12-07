"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

// A one-line "what is this place" banner at the top of /today, so a brand-new
// player understands the loop in 5 seconds. Dismissible (remembered in
// localStorage) so it doesn't nag returning players.
export function WelcomeBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(localStorage.getItem("amarti_welcome_dismissed") !== "1");
  }, []);

  if (!show) return null;

  function dismiss() {
    try { localStorage.setItem("amarti_welcome_dismissed", "1"); } catch {}
    setShow(false);
  }

  return (
    <div className="relative overflow-hidden rounded-card border border-brand/30 bg-brand/10 p-4 lg:p-5">
      <button
        type="button"
        onClick={dismiss}
        aria-label="סגור"
        className="absolute end-3 top-3 text-muted transition-colors hover:text-fg"
      >
        ✕
      </button>
      <h2 className="text-lg font-extrabold lg:text-xl">ברוכים הבאים לאמרתי לכם 👑</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted">
        עונים על תחזיות יומיות — כל ניחוש נכון שווה <span className="font-bold text-fg">10 נקודות</span> שמטפסות אתכם בטבלה. בדרך צוברים <span className="font-bold text-fg">צ׳קלים</span> (מטבע המשחק, בלי כסף אמיתי) ממשימות ומרצף יומי 🔥 — ומשחקים בהם בשוק התחזיות.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={dismiss} className="btn-brand btn-sm">
          🎯 ענה על שאלות היום
        </button>
        <Link href="/create" className="btn-ghost btn-sm">👥 צור ליגה עם חברים</Link>
        <Link href="/help" className="text-sm font-bold text-muted underline-offset-2 hover:text-fg hover:underline">איך זה עובד?</Link>
      </div>
    </div>
  );
}
