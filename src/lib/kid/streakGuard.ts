/**
 * Durchklick-Schutz (Kid View): when the 3rd card in a row is ticked within
 * 40 s of the first, the next card gets a silent 60 s minimum-time lock.
 * Pure machine rule — no bear, no message.
 */
export const STREAK_COUNT = 3;
export const STREAK_WINDOW_MS = 40_000;
export const STREAK_GUARD_MS = 60_000;

export type StreakEntry = { id: string; label: string; at: number };
export type StreakState = { day?: string; guardUntil?: number; recent?: StreakEntry[]; incident?: { id: string; items: StreakEntry[]; at: number } };

/** Validate shared state before rendering it; never leak a different day's incident. */
export function readStreakState(value: unknown): StreakState {
  if (!value || typeof value !== "object") return {};
  const row = value as StreakState;
  if (typeof row.day !== "string") return {};
  const incident = row.incident;
  const valid = incident && typeof incident.id === "string" && Array.isArray(incident.items)
    && incident.items.every((i) => typeof i.id === "string" && typeof i.label === "string" && Number.isFinite(i.at));
  return { day: row.day, guardUntil: Number.isFinite(row.guardUntil) ? row.guardUntil : undefined, incident: valid ? incident : undefined };
}

/** Returns the new list of recent completion times and the guard end (or null). */
export function registerCompletion(
  recent: number[],
  at: number,
): { recent: number[]; guardUntil: number | null } {
  const next = [...recent, at].filter((t) => at - t < STREAK_WINDOW_MS);
  if (next.length >= STREAK_COUNT) return { recent: [], guardUntil: at + STREAK_GUARD_MS };
  return { recent: next, guardUntil: null };
}

export function guardProgress(guardUntil: number | null, now: number): number {
  if (!guardUntil || now >= guardUntil) return 1;
  return Math.max(0, 1 - (guardUntil - now) / STREAK_GUARD_MS);
}
