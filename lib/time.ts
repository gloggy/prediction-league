import { TZ } from "./constants";

// All date logic is timezone-aware (Asia/Jerusalem) using only Intl — no
// date library, per the "no extra libraries" rule.

interface JlmParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  weekday: number; // 0=Sun .. 6=Sat
}

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour12: false,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
});

const WEEKDAYS: Record<string, number> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
};

/** Wall-clock parts of an instant, as seen in Jerusalem. */
export function jlmParts(date: Date): JlmParts {
  const p: Record<string, string> = {};
  for (const part of partsFmt.formatToParts(date)) p[part.type] = part.value;
  // 24h formatter can emit "24" at midnight in some engines; normalize to 0.
  const hour = Number(p.hour) % 24;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour,
    minute: Number(p.minute),
    weekday: WEEKDAYS[p.weekday] ?? 0,
  };
}

/** Offset (ms) between Jerusalem wall clock and UTC at the given instant. */
function jlmOffsetMs(date: Date): number {
  const p = jlmParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  // Round the source instant down to the minute to match parts precision.
  const src = Math.floor(date.getTime() / 60000) * 60000;
  return asUtc - src;
}

/**
 * Convert a Jerusalem wall-clock time (as typed in a datetime-local input,
 * e.g. "2026-06-08T21:00") into a UTC ISO string. Handles DST by computing
 * the offset at the target instant.
 */
export function jlmWallClockToUtcIso(local: string): string {
  const m = local.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return new Date(local).toISOString();
  const [, y, mo, d, h, mi] = m.map(Number) as unknown as number[];
  // First guess: treat the wall clock as if it were UTC, then subtract offset.
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let offset = jlmOffsetMs(new Date(guess));
  // Re-sample the offset at the corrected instant. On the two annual DST-transition
  // days the offset at `guess` differs from the offset at the true instant, so a
  // single pass is an hour off (e.g. a week-start landing at 01:00 instead of
  // 00:00); one refinement converges to the right side of the transition.
  offset = jlmOffsetMs(new Date(guess - offset));
  return new Date(guess - offset).toISOString();
}

/** ISO string for "now + N hours". Used by the seed for open questions. */
export function isoFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600_000).toISOString();
}

const timeFmt = new Intl.DateTimeFormat("he-IL", {
  timeZone: TZ,
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
});

/** "21:00" in Jerusalem time. */
export function jlmTime(date: Date): string {
  return timeFmt.format(date);
}

/**
 * Friendly Hebrew countdown to closing, e.g. "נסגר בעוד שעתיים",
 * "נסגר בעוד 12 דקות", "נסגר בעוד 3 ימים". A live countdown reads as more
 * urgent and personal than a wall-clock time.
 */
export function closesAtHe(closesAtIso: string, now: Date = new Date()): string {
  const diffMs = new Date(closesAtIso).getTime() - now.getTime();
  if (diffMs <= 0) return "נסגר";

  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "נסגר עוד רגע";
  if (minutes < 60) {
    return minutes === 1 ? "נסגר בעוד דקה" : `נסגר בעוד ${minutes} דקות`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    if (hours === 1) return "נסגר בעוד שעה";
    if (hours === 2) return "נסגר בעוד שעתיים";
    return `נסגר בעוד ${hours} שעות`;
  }

  const days = Math.floor(hours / 24);
  if (days === 1) return "נסגר בעוד יום";
  if (days === 2) return "נסגר בעוד יומיים";
  return `נסגר בעוד ${days} ימים`;
}

/** Jerusalem calendar-day key "Y-M-D" — used for streak day comparisons. */
export function jlmDateKey(date: Date): string {
  const p = jlmParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Short Hebrew date like "7.6" for the profile prediction history. */
export function shortDateHe(iso: string): string {
  const p = jlmParts(new Date(iso));
  return `${p.day}.${p.month}`;
}

/** "כמה זמן עבר" — relative Hebrew time for comments/posts, e.g. "עכשיו",
 * "לפני 5 דקות", "לפני 3 שעות", "אתמול", "לפני 4 ימים". Older than a week falls
 * back to a short date. */
export function timeAgoHe(iso: string, now: Date = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime();
  if (diff < 0) return "עכשיו";
  const min = Math.floor(diff / 60000);
  if (min < 1) return "עכשיו";
  if (min < 60) return min === 1 ? "לפני דקה" : `לפני ${min} דקות`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return hr === 1 ? "לפני שעה" : hr === 2 ? "לפני שעתיים" : `לפני ${hr} שעות`;
  const days = Math.floor(hr / 24);
  if (days === 1) return "אתמול";
  if (days < 7) return days === 2 ? "לפני יומיים" : `לפני ${days} ימים`;
  return shortDateHe(iso);
}

/**
 * UTC ISO of the start of the current Israeli week — Sunday 00:00 Jerusalem.
 * Used by the weekly-champion logic to bucket results into weeks.
 */
export function jlmWeekStartIso(date: Date = new Date()): string {
  const p = jlmParts(date); // weekday: 0 = Sunday
  const sunday = new Date(date.getTime() - p.weekday * 86400_000);
  const s = jlmParts(sunday);
  const local = `${s.year}-${String(s.month).padStart(2, "0")}-${String(s.day).padStart(2, "0")}T00:00`;
  return jlmWallClockToUtcIso(local);
}
