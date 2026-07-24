/**
 * Pure helpers that enforce the "preserve the past" rule for any code path
 * that rewrites today's planned schedule (manual "Apply template", AI draft
 * merge, future Adaptive-Replan v2, etc.).
 *
 * Wave 2 extraction: moved here from `src/lib/planner/dayReplanGuard.ts`,
 * which now re-exports these symbols. Kept UI/DB-agnostic and pure so the
 * public "Elija OS" tenant and the private dogfooding tenant share exactly
 * one implementation.
 *
 * Rules
 * -----
 * 1. Any planned item whose computed end-time is at or before "now" is
 *    LOCKED — never modified, never removed.
 * 2. Replanning is only allowed to insert/replace items in the [now, EOD]
 *    window.
 * 3. When a template is applied to TODAY, every staged item's `startTime`
 *    is shifted forward so that the earliest staged item starts at or
 *    after `now` (preserving relative offsets between staged items).
 *    Future days bypass the shift — full overwrite is allowed there.
 */

import { berlinDateISO, berlinMinutesOfDay } from "../time/berlinNow";

export type ScheduledItem = {
  id?: string;
  startTime?: string | null; // "HH:MM"
  endTime?: string | null; // "HH:MM"
  /** Minutes of estimated duration. Used as fallback when endTime is absent. */
  estimatedDurationMinutes?: number;
  /** Anything else the caller wants to carry through unchanged. */
  [key: string]: unknown;
};

function hhmmToMin(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = hhmm.slice(0, 5).match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function minToHHMM(total: number): string {
  const safe = Math.max(0, Math.min(24 * 60 - 1, Math.round(total)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function splitDayAtNow<T extends ScheduledItem>(
  items: T[],
  nowMinutes: number,
): { locked: T[]; mutable: T[] } {
  const locked: T[] = [];
  const mutable: T[] = [];
  for (const it of items) {
    const start = hhmmToMin(it.startTime);
    const end =
      hhmmToMin(it.endTime) ??
      (start != null && it.estimatedDurationMinutes != null
        ? start + it.estimatedDurationMinutes
        : null);
    if (end != null && end <= nowMinutes) {
      locked.push(it);
    } else {
      mutable.push(it);
    }
  }
  return { locked, mutable };
}

export function shiftItems<T extends ScheduledItem>(
  items: T[],
  deltaMinutes: number,
): T[] {
  if (deltaMinutes === 0) return items.slice();
  return items.map((it) => {
    const next: T = { ...it };
    const s = hhmmToMin(it.startTime);
    const e = hhmmToMin(it.endTime);
    if (s != null) (next as ScheduledItem).startTime = minToHHMM(s + deltaMinutes);
    if (e != null) (next as ScheduledItem).endTime = minToHHMM(e + deltaMinutes);
    return next;
  });
}

export function projectTemplateToNow<T extends ScheduledItem>(
  staged: T[],
  nowMinutes: number,
): T[] {
  let earliest: number | null = null;
  for (const it of staged) {
    const s = hhmmToMin(it.startTime);
    if (s != null && (earliest == null || s < earliest)) earliest = s;
  }
  if (earliest == null) return staged.slice();
  const delta = nowMinutes - earliest;
  if (delta <= 0) return staged.slice();
  return shiftItems(staged, delta);
}

export function applyTemplateSafe<TExisting extends ScheduledItem, TStaged extends ScheduledItem>(
  existing: TExisting[],
  staged: TStaged[],
  opts: { dayDate: string; now?: Date } = { dayDate: berlinDateISO() },
): {
  preserved: TExisting[];
  toInsert: TStaged[];
  shiftedByMinutes: number;
} {
  const isToday = opts.dayDate === berlinDateISO(opts.now);
  if (!isToday) {
    return { preserved: [], toInsert: staged.slice(), shiftedByMinutes: 0 };
  }
  const nowMin = berlinMinutesOfDay(opts.now);
  const { locked } = splitDayAtNow(existing, nowMin);
  const projected = projectTemplateToNow(staged, nowMin);
  let earliest: number | null = null;
  for (const it of staged) {
    const s = hhmmToMin(it.startTime);
    if (s != null && (earliest == null || s < earliest)) earliest = s;
  }
  const shift = earliest == null ? 0 : Math.max(0, nowMin - earliest);
  return { preserved: locked, toInsert: projected, shiftedByMinutes: shift };
}
