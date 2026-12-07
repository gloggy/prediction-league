"use client";

import { useEffect, useState } from "react";
import { inviteMessage } from "@/lib/invite";

// "הזמן חברים" — the product's only free acquisition channel. Opens WhatsApp
// pre-filled with the join link.
export function InviteButton({ inviteCode, leagueName }: { inviteCode: string; leagueName: string }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState(""); // set after mount to avoid SSR/client mismatch
  useEffect(() => setOrigin(window.location.origin), []);
  const inviteUrl = `${origin}/join/${inviteCode}`;
  const waLink = `https://wa.me/?text=${encodeURIComponent(inviteMessage(leagueName, inviteUrl))}`;

  return (
    <div className="flex items-stretch gap-2">
      <a href={waLink} target="_blank" rel="noreferrer" className="btn-wa flex-1">
        📲 הזמינו בוואטסאפ
      </a>
      <button
        className="btn-ghost shrink-0"
        title="העתק קישור הזמנה"
        onClick={() => {
          navigator.clipboard?.writeText(inviteUrl);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "הועתק ✓" : "🔗 קישור"}
      </button>
    </div>
  );
}
