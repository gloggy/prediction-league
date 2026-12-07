"use client";

import { useEffect, useState } from "react";

// One-tap WhatsApp share. The app link is appended client-side so shares always
// point home (virality). Used for success/bets/profile/market.
export function ShareButton({
  text,
  label = "שתף בוואטסאפ",
  className = "btn-wa w-full",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const body = origin ? `${text}\n${origin}` : text;
  const href = `https://wa.me/?text=${encodeURIComponent(body)}`;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      📲 {label}
    </a>
  );
}
