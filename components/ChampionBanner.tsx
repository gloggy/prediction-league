"use client";

import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/constants";
import { Mascot } from "./Mascot";

// The weekly champion moment: a celebratory trophy banner on the league's
// social surface, with a one-tap share of the trophy card — turning the
// champion's brag into a recruiting message.
export function ChampionBanner({
  leagueId,
  name,
  points,
  period,
  inviteCode,
  leagueName,
}: {
  leagueId: string;
  name: string;
  points: number;
  period: "last" | "current";
  inviteCode: string;
  leagueName: string;
}) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const title = period === "last" ? "🏆 חזאי השבוע" : "🏆 מוביל השבוע";
  const inviteUrl = `${origin}/join/${inviteCode}`;
  const message =
    `${title}: ${name} עם ${points} נק׳ ב"${APP_NAME}" (ליגת ${leagueName})!\n` +
    `בואו תנסו לעצור אותו:\n${inviteUrl}`;
  const waLink = `https://wa.me/?text=${encodeURIComponent(message)}`;

  return (
    // mt-12 reserves room for the mascot, which is pulled up out of the card
    // with -mt-12 — without it the trophy bleeds up over the tab bar / header.
    <div className="card mt-12 border-brand/40 bg-brand/10 p-4 pt-0 text-center">
      <div className="-mt-12 mb-1 flex justify-center">
        <Mascot pose="win" size={104} float fallbackEmoji="🏆" />
      </div>
      <div className="text-sm font-bold text-muted">{title}</div>
      <div className="mt-1 text-2xl font-extrabold text-brand">{name}</div>
      <div className="text-sm text-muted">{points} נקודות</div>
      <a href={waLink} target="_blank" rel="noreferrer" className="btn-wa mt-3 w-full">
        שתף את החזאי 🏆
      </a>
    </div>
  );
}
