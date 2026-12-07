"use client";

import { useEffect, useState } from "react";
import { MIN_LEAGUE_SIZE } from "@/lib/constants";
import { inviteMessage } from "@/lib/invite";

// One cohesive invite card for a league: progress toward a "full" league, the
// big copyable invite code, and the WhatsApp / copy-link actions. Consolidates
// what used to be three separate stacked cards (InviteProgress + LeagueCode +
// InviteButton) into the single block the design calls for.
export function LeagueInviteCard({
  memberCount,
  inviteCode,
  leagueName,
}: {
  memberCount: number;
  inviteCode: string;
  leagueName: string;
}) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [origin, setOrigin] = useState(""); // set after mount to avoid SSR mismatch
  useEffect(() => setOrigin(window.location.origin), []);

  const inviteUrl = `${origin}/join/${inviteCode}`;
  const waLink = `https://wa.me/?text=${encodeURIComponent(inviteMessage(leagueName, inviteUrl))}`;

  const target = MIN_LEAGUE_SIZE;
  const remaining = Math.max(0, target - memberCount);
  const pct = Math.min(100, Math.round((memberCount / target) * 100));

  const flash = (set: (v: boolean) => void) => {
    set(true);
    setTimeout(() => set(false), 1500);
  };

  return (
    <div className="card flex flex-col gap-4 p-4 lg:p-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-extrabold">
            {remaining > 0
              ? `${remaining === 1 ? "עוד חבר אחד" : `עוד ${remaining} חברים`} לגודל המומלץ 🏆`
              : "🎉 גודל מושלם — אפשר תמיד להזמין עוד!"}
          </span>
          <span className="text-sm font-bold text-muted tabular-nums" title="גודל מומלץ לליגה">
            {remaining > 0 ? `${memberCount}/${target}` : `${memberCount} חברים`}
          </span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-4 py-2.5">
        <div className="min-w-0">
          <p className="eyebrow mb-0.5">קוד הזמנה</p>
          <p className="text-2xl font-extrabold tracking-[0.22em] text-brand">{inviteCode}</p>
        </div>
        <button
          onClick={() => { navigator.clipboard?.writeText(inviteCode); flash(setCopiedCode); }}
          className="btn-ghost btn-sm shrink-0"
        >
          {copiedCode ? "הועתק ✓" : "העתק קוד"}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <a href={waLink} target="_blank" rel="noreferrer" className="btn-wa w-full">
          📲 הזמן חברים בוואטסאפ
        </a>
        <button
          className="btn-ghost w-full"
          onClick={() => { navigator.clipboard?.writeText(inviteUrl); flash(setCopiedLink); }}
        >
          {copiedLink ? "הקישור הועתק ✓" : "העתק קישור הזמנה"}
        </button>
      </div>

      <p className="text-sm text-muted">
        {remaining > 0
          ? `8 חברים זה הגודל הכי כיף — אבל אין הגבלה, תזמינו כמה שבא לכם.`
          : "אין הגבלה על גודל הליגה — ככל שיותר חברים, יותר כיף."}
      </p>
    </div>
  );
}
