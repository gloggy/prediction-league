"use client";

import { useEffect, useRef, useState } from "react";

// Animates a number counting up to its value on mount — the small flourish that
// makes points / coins / balances feel earned. Eased, ~0.7s, and instant for
// users who prefer reduced motion. Decorative only.
export function CountUp({
  value,
  durationMs = 750,
  className,
  prefix = "",
  suffix = "",
}: {
  value: number;
  durationMs?: number;
  className?: string;
  prefix?: string;
  suffix?: string;
}) {
  const [n, setN] = useState(value);
  const fromRef = useRef(0);

  useEffect(() => {
    const reduce = typeof window !== "undefined"
      && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setN(value); return; }

    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      setN(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);

  return <span className={className}>{prefix}{n.toLocaleString("he-IL")}{suffix}</span>;
}
