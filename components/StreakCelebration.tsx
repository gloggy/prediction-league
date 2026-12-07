"use client";

import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/constants";
import { Mascot } from "./Mascot";

// Fires at the moment of the first vote of the day (driven by query params the
// vote action sets). Normal increments get a 2s toast; milestones get a
// full-screen takeover with a share button. Clears the URL so it never replays.
export function StreakCelebration({
  kind,
  streak,
  milestone,
  freezesRemaining,
  inviteCode,
  leagueName,
}: {
  kind: "inc" | "freeze" | "reset";
  streak: number;
  milestone: boolean;
  freezesRemaining: number;
  inviteCode: string;
  leagueName: string;
}) {
  const [open, setOpen] = useState(true);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    // Strip the streak params so a refresh doesn't replay the celebration.
    const url = new URL(window.location.href);
    ["se", "sn", "sm", "sf"].forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(null, "", url.pathname + url.search);
    // Toasts auto-dismiss; the milestone takeover stays a touch longer.
    const ms = milestone ? 3500 : kind === "freeze" ? 3000 : 2000;
    const t = setTimeout(() => setOpen(false), ms);
    return () => clearTimeout(t);
  }, [kind, milestone]);

  if (!open) return null;

  // ---- Milestone: full-screen takeover ------------------------------------
  if (milestone) {
    const inviteUrl = `${origin}/join/${inviteCode}`;
    const message =
      `🔥 ${streak} ימים רצוף ב"${APP_NAME}". בוא תראה אם אתה יכול להגיע אליי:\n` +
      `${inviteUrl}`;
    const waLink = `https://wa.me/?text=${encodeURIComponent(message)}`;
    return (
      <div
        className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-5 bg-ink/95 p-6 text-center"
        onClick={() => setOpen(false)}
      >
        <Mascot pose="fire" size={190} className="animate-pop-in drop-shadow-[0_18px_44px_rgba(251,146,60,0.45)]" />
        <div className="text-7xl font-extrabold text-[#FB923C]">{streak}</div>
        <div className="text-2xl font-extrabold text-fg">{streak} ימים רצוף — אש 🔥</div>
        <a
          href={waLink}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="btn-wa mt-2 w-full max-w-xs text-lg"
        >
          שתף 🔥
        </a>
        <div className="text-sm text-muted">הקש כדי לסגור</div>
      </div>
    );
  }

  // ---- Normal: small toast under the header --------------------------------
  const text =
    kind === "freeze"
      ? `הצלת את הרצף שלך! נשארה לך הגנה אחת החודש`
      : `רצף יומי: ${streak} 🔥`;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[70] flex justify-center px-4">
      <div className="animate-toast-in rounded-2xl border border-brand/40 bg-surface px-5 py-3 text-center font-extrabold text-brand shadow-lg shadow-black/30">
        {text}
      </div>
    </div>
  );
}
