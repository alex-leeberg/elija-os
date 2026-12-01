/**
 * Offline readiness of the Kid View ("Flugmodus-Garantie").
 *
 * Three things must be on the device before the tablet survives hours without
 * network: today's plan (read-only snapshot), the pictures of the active theme
 * and every recorded bear/talker sentence. This module only does the maths —
 * the divider line in Kid View draws the result, nothing here touches the day.
 */
export type ReadinessPart = { done: number; total: number };
export type OfflineReadiness = {
  /** A same-day read-only plan snapshot is stored on this device. */
  plan: boolean;
  pictures: ReadinessPart;
  voice: ReadinessPart;
};

export const EMPTY_READINESS: OfflineReadiness = {
  plan: false,
  // total -1 = "not counted yet" (never complete); total 0 = "nothing to store".
  pictures: { done: 0, total: -1 },
  voice: { done: 0, total: -1 },
};

/** Weights: plan first (safety of the day), then voice, then pictures. */
const WEIGHT = { plan: 0.3, voice: 0.35, pictures: 0.35 } as const;

function fraction(part: ReadinessPart): number {
  if (part.total < 0) return 0; // not counted yet: never looks complete
  if (part.total === 0) return 1; // counted, nothing to store
  return Math.max(0, Math.min(1, part.done / part.total));
}

/** 0..100, integer. 100 only when every part is fully on the device. */
export function readinessPercent(r: OfflineReadiness): number {
  if (!r.plan) {
    // Without a plan snapshot the tablet cannot survive a reload: never 100.
    const rest = WEIGHT.voice * fraction(r.voice) + WEIGHT.pictures * fraction(r.pictures);
    return Math.min(99, Math.floor(rest * 100));
  }
  const raw = WEIGHT.plan + WEIGHT.voice * fraction(r.voice) + WEIGHT.pictures * fraction(r.pictures);
  const pct = Math.floor(raw * 100 + 1e-9);
  const complete = fraction(r.voice) === 1 && fraction(r.pictures) === 1;
  return complete ? 100 : Math.min(99, pct);
}

/**
 * Dash pattern of the divider line: fixed 12px period, the gap shrinks as more
 * is stored. 100% = solid line (gap 0), 0% = mostly gaps.
 */
export function dividerDash(percent: number, period = 12): { dash: number; gap: number } {
  const p = Math.max(0, Math.min(100, percent)) / 100;
  if (p >= 1) return { dash: period, gap: 0 };
  const gap = Math.max(1, Math.round((1 - p) * (period - 2)));
  return { dash: period - gap, gap };
}
