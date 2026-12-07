"use client";

import { useEffect, useState } from "react";

// Pure-CSS confetti for the "צדקת!" reveal — no animation library.
// Pieces are generated only after mount (useEffect) so the server renders an
// empty container and there's no random-vs-random hydration mismatch.
const COLORS = ["#FFD23F", "#34D399", "#60A5FA", "#F472B6", "#FB923C", "#A78BFA"];

interface Piece {
  left: number;
  delay: number;
  dur: number;
  w: number;
}

export function Confetti({ count = 44 }: { count?: number }) {
  const [pieces, setPieces] = useState<Piece[]>([]);

  useEffect(() => {
    setPieces(
      Array.from({ length: count }, () => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 2 + Math.random() * 1.6,
        w: 6 + Math.random() * 8,
      })),
    );
  }, [count]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            top: 0,
            left: `${p.left}%`,
            width: p.w,
            height: p.w * 0.4,
            borderRadius: 2,
            background: COLORS[i % COLORS.length],
            animation: `confetti-fall ${p.dur}s linear ${p.delay}s forwards`,
          }}
        />
      ))}
    </div>
  );
}
