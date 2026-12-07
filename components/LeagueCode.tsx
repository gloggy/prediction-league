"use client";

import { useState } from "react";

// The league's private invite code, shown plainly in the league screen so any
// member can read it off and share it. Friends type it into the "הצטרף" tab.
export function LeagueCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="card flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="eyebrow mb-1">קוד הזמנה לליגה</p>
        <p className="text-3xl font-extrabold tracking-[0.22em] text-brand">{code}</p>
        <p className="mt-1 text-xs text-muted">חברים מצטרפים עם הקוד הזה דרך לשונית ״הצטרף״</p>
      </div>
      <button onClick={copy} className="btn-ghost btn-sm shrink-0">
        {copied ? "הועתק ✓" : "העתק"}
      </button>
    </div>
  );
}
