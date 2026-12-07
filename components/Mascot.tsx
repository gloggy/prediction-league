"use client";

import Image from "next/image";
import { useState } from "react";

// The brand mascot: the golden speech-bubble-check character. Four poses live as
// PNGs in /public/mascot. Served through next/image so each is auto-resized to
// the displayed size and delivered as a lightweight webp (the source PNGs are
// ~1.3MB; on screen they ship as tens of KB). Falls back to an emoji badge if a
// file is missing, so the app never shows a broken image.
export type MascotPose = "point" | "win" | "think" | "shrug" | "sad" | "fire" | "cheer" | "wave" | "coin";

export function Mascot({
  pose,
  size = 128,
  className = "",
  float = false,
  fallbackEmoji,
}: {
  pose: MascotPose;
  size?: number;
  className?: string;
  float?: boolean;
  fallbackEmoji?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return fallbackEmoji ? (
      <div
        className="flex items-center justify-center rounded-2xl bg-brand/10 ring-1 ring-brand/20"
        style={{ width: size * 0.62, height: size * 0.62, fontSize: size * 0.3 }}
        aria-hidden
      >
        {fallbackEmoji}
      </div>
    ) : null;
  }

  return (
    <Image
      src={`/mascot/${pose}.png`}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
      draggable={false}
      priority={pose === "point"}
      className={`${float ? "animate-float" : ""} pointer-events-none select-none object-contain ${className}`}
    />
  );
}
