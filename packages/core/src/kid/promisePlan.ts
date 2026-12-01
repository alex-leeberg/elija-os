/**
 * Promised day + time → the day's plan and the child's hourglass.
 *
 * A day promise with a time ("Sonntag 15:00") becomes, on that day:
 *   1. a fixed-time plan card, inserted chronologically among the top-level
 *      rows (routine steps are nested, so it always lands after a routine);
 *   2. an hourglass that runs from the start of the day to that time.
 * Pure rules, Europe/Berlin only.
 */
import type { WishPromise } from "./wishPromise";

/** Presets offered to the parent after picking a day. */
export const PROMISE_TIME_PRESETS = ["10:00", "15:00", "17:30"] as const;
export const DEFAULT_PROMISE_TIME = "15:00";
/** The day's hourglass never starts before the child is usually awake. */
export const HOURGLASS_DAY_START = "07:00";
/** Without any timed rows the card becomes the 4th activity. */
export const FALLBACK_POSITION_INDEX = 3;

export function parseHHMM(s: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function berlinOffsetMs(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - utcMs;
}

/** Instant (ms) of a Berlin wall-clock time on a Berlin day. DST-safe. */
export function berlinInstant(day: string, hhmm: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const min = parseHHMM(hhmm) ?? 0;
  const guess = Date.UTC(y!, (m ?? 1) - 1, d ?? 1, Math.floor(min / 60), min % 60);
  const first = guess - berlinOffsetMs(guess);
  return guess - berlinOffsetMs(first);
}

/**
 * On its day, a timed day promise is shown as a running hourglass. The sand
 * starts at the later of 07:00 and the promise's creation/move, so the level
 * is stable across reloads and never jumps.
 */
export function effectivePromise(p: WishPromise, today: string): WishPromise {
  if (p.kind !== "day" || !p.targetDate || !p.targetTime || p.targetDate !== today) return p;
  const end = berlinInstant(today, p.targetTime);
  const dayStart = berlinInstant(today, HOURGLASS_DAY_START);
  const anchor = Math.max(dayStart, Date.parse(p.changedAt ?? p.startedAt) || dayStart);
  const start = Math.min(anchor, end - 60_000);
  return { ...p, kind: "timer", startedAt: new Date(start).toISOString(), targetAt: new Date(end).toISOString(), pausedAt: null };
}

export type PlanRow = { id: string; position: number; startTime: string | null };

/**
 * Where the promised card goes among the top-level rows (sorted by position):
 * after the last row that starts at or before the promised time; rows without
 * a time inherit the previous row's time. Without any time → 4th place.
 */
export function promiseInsertIndex(rows: readonly PlanRow[], targetTime: string): number {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const target = parseHHMM(targetTime);
  if (target == null || !sorted.some((r) => parseHHMM(r.startTime) != null)) return Math.min(FALLBACK_POSITION_INDEX, sorted.length);
  let idx = 0;
  let last: number | null = null;
  sorted.forEach((r, i) => {
    const t = parseHHMM(r.startTime) ?? last;
    if (t != null) last = t;
    if (t != null && t <= target) idx = i + 1;
    if (t == null && idx === i) idx = i + 1; // untimed head rows (wake-up) stay before
  });
  return idx;
}

/** Day segment for the inserted card, matching the planner's buckets. */
export function segmentFor(hhmm: string): "morning" | "late_morning" | "noon" | "afternoon" | "evening" {
  const h = Math.floor((parseHHMM(hhmm) ?? 480) / 60);
  if (h < 9) return "morning";
  if (h < 12) return "late_morning";
  if (h < 14) return "noon";
  if (h < 18) return "afternoon";
  return "evening";
}

/** Which promise belongs into which day's plan (active, timed, that day). */
export function promisesForPlanDate(list: readonly WishPromise[], planDate: string): WishPromise[] {
  return list.filter((p) => p.status === "active" && p.kind === "day" && p.targetDate === planDate && !!p.targetTime);
}

/** School / holiday marker of a day from the subscribed holiday calendar. */
export type SchoolDayKind = "school" | "school_holiday" | "public_holiday" | "weekend";
export type CalendarMark = { date: string; kind: string; name: string | null };

export function schoolDayKind(day: string, marks: readonly CalendarMark[]): { kind: SchoolDayKind; name: string | null } {
  const own = marks.filter((m) => m.date === day);
  const pub = own.find((m) => m.kind === "public_holiday");
  if (pub) return { kind: "public_holiday", name: pub.name };
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
  if (wd === 0 || wd === 6) return { kind: "weekend", name: null };
  const sch = own.find((m) => m.kind === "school_holiday");
  if (sch) return { kind: "school_holiday", name: sch.name };
  return { kind: "school", name: null };
}
