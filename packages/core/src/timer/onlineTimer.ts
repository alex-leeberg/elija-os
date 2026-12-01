/**
 * Public online hourglass (`/sanduhr`): same sand math as the in-app wish
 * timer (`sandFraction`/`remainingMs` from wishPromise.ts), so both can never drift.
 */
import { remainingMs, sandFraction } from "../kid/wishPromise";

export const TIMER_PRESETS = [1, 2, 5, 10, 15, 30] as const;
export const TIMER_MIN_MINUTES = 1;
export const TIMER_MAX_MINUTES = 120;

export interface OnlineTimerRun { startedAt: string; targetAt: string; pausedAt: string | null }

export function clampMinutes(n: number): number {
  if (!Number.isFinite(n)) return TIMER_MIN_MINUTES;
  return Math.min(TIMER_MAX_MINUTES, Math.max(TIMER_MIN_MINUTES, Math.round(n)));
}

export function startRun(minutes: number, nowMs: number): OnlineTimerRun {
  return { startedAt: new Date(nowMs).toISOString(), targetAt: new Date(nowMs + clampMinutes(minutes) * 60_000).toISOString(), pausedAt: null };
}

export function runFraction(run: OnlineTimerRun, nowMs: number): number { return sandFraction(run, nowMs); }
export function runRemainingMs(run: OnlineTimerRun, nowMs: number): number { return remainingMs(run, nowMs); }
export function runDone(run: OnlineTimerRun, nowMs: number): boolean { return runRemainingMs(run, nowMs) <= 0; }

/** Spoken "about N minutes": rounded up, under one minute → "less than a minute". */
export function spokenRemaining(ms: number): { unit: "lessThanMinute" | "minutes"; count: number } {
  if (ms <= 0) return { unit: "minutes", count: 0 };
  if (ms < 60_000) return { unit: "lessThanMinute", count: 0 };
  return { unit: "minutes", count: Math.ceil(ms / 60_000) };
}
