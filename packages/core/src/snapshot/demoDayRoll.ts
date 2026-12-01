/**
 * Pure planning logic for the self-refreshing public demo day.
 *
 * The demo tenant holds exactly ONE `planned_days` row, pinned to the Berlin
 * date at publish time. Without a nightly roll the demo's "today" silently
 * empties out at midnight. Re-dating is a pure date swap: plan item times are
 * stored as wall-clock `HH:MM`, so a Berlin-local date change is DST-safe by
 * construction — no instant maths, nothing to shift.
 *
 * This module decides WHAT to do; the server module performs the writes.
 */

import { addDaysToDayKey, elijaDayStartInstant } from "../planner/dayRollover";

export type DemoDayRollAction = "empty" | "noop" | "roll";

export type DemoDayRollPlan = {
  action: DemoDayRollAction;
  /** The demo day that should become "today" (null when nothing exists). */
  fromDate: string | null;
  /** Berlin-local target date. */
  toDate: string;
  /** Surplus demo days that must be deleted so exactly one day survives. */
  deleteDates: string[];
};

/**
 * @param existingDates every `plan_date` currently present in the demo tenant
 * @param today Berlin-local `YYYY-MM-DD`
 */
export function planDemoDayRoll(input: {
  existingDates: readonly string[];
  today: string;
}): DemoDayRollPlan {
  const unique = [...new Set(input.existingDates.filter((d) => typeof d === "string" && d.length === 10))];
  // Newest first — the most recently published day is the canonical one.
  unique.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  if (unique.length === 0) {
    return { action: "empty", fromDate: null, toDate: input.today, deleteDates: [] };
  }

  const keep = unique.includes(input.today) ? input.today : unique[0];
  const deleteDates = unique.filter((d) => d !== keep);

  return {
    action: keep === input.today ? "noop" : "roll",
    fromDate: keep,
    toDate: input.today,
    deleteDates,
  };
}

/**
 * Re-anchor a curated kid-talker timestamp onto a new day.
 *
 * The curated sentences of the Demo Master belong to the ONE curated day. When
 * that day is re-dated to "today", the sentences must travel with it, otherwise
 * the parent inbox — which loads from the start of today on purpose — drops
 * them and the Live tab shows a day without its conversation.
 *
 * The Berlin WALL CLOCK time of day is preserved (the sentence keeps its place
 * in the protocol) while the date becomes the anchor. DST-safe: the target
 * instant is resolved through the real Berlin offset of the anchor day.
 */
const ROLL_TZ = "Europe/Berlin";

function berlinParts(at: Date): { date: string; time: string } {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: ROLL_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(at)) if (part.type !== "literal") p[part.type] = part.value;
  const hour = p['hour'] === "24" ? "00" : p['hour'];
  return {
    date: `${p['year']}-${p['month']}-${p['day']}`,
    time: `${hour}:${p['minute']}:${p['second']}`,
  };
}

/** Instant whose Berlin wall clock is exactly `date` + `time`. */
function berlinWallClockInstant(date: string, time: string): Date {
  let guess = new Date(`${date}T${time}Z`);
  // Two correction rounds settle every offset, including DST boundaries.
  for (let i = 0; i < 2; i += 1) {
    const seen = berlinParts(guess);
    const target = Date.parse(`${date}T${time}Z`);
    const actual = Date.parse(`${seen.date}T${seen.time}Z`);
    if (actual === target) break;
    guess = new Date(guess.getTime() + (target - actual));
  }
  return guess;
}

export function rollKidMessageTimestamp(input: {
  /** Existing timestamp (ISO / anything `Date` parses). */
  createdAt: string;
  /** Berlin-local `YYYY-MM-DD` the curated day now lives on. */
  anchorDate: string;
  /** Clamp horizon; the inbox ignores future rows as clock skew. */
  nowMs?: number;
}): string | null {
  const at = new Date(input.createdAt);
  if (Number.isNaN(at.getTime())) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.anchorDate)) return null;
  const { date, time } = berlinParts(at);
  // Same Berlin day already → nothing to move.
  if (date === input.anchorDate) return null;
  const rolled = berlinWallClockInstant(input.anchorDate, time);
  const nowMs = input.nowMs;
  if (typeof nowMs === "number" && rolled.getTime() > nowMs) {
    // Never land in the future: the inbox drops such rows, which would hide the
    // curated conversation for the rest of the day.
    return new Date(nowMs - 60_000).toISOString();
  }
  return rolled.toISOString();
}

/**
 * Place a curated sentence INSIDE the Elija day, not just on its calendar date.
 *
 * The inbox horizon is 03:00 Berlin. A curated sentence whose wall clock reads
 * 02:19 therefore belongs to the NEXT calendar date of the same Elija day —
 * anchoring it on the calendar date alone made it invisible. If that placement
 * would land in the future, it is clamped to "a minute ago", because the inbox
 * ignores future rows as clock skew.
 */
export function clampCuratedMessageIntoDay(input: {
  /** Berlin wall clock of the curated sentence, `HH:MM:SS`. */
  berlinTime: string;
  /** Elija day key the curated day now lives on. */
  dayKey: string;
  nowMs: number;
}): string {
  const { berlinTime, dayKey, nowMs } = input;
  const dayStart = elijaDayStartInstant(dayKey).getTime();
  let at = berlinWallClockInstant(dayKey, berlinTime).getTime();
  // Before 03:00 → same wall clock, next calendar date: still this Elija day.
  if (at < dayStart) {
    at = berlinWallClockInstant(addDaysToDayKey(dayKey, 1), berlinTime).getTime();
  }
  const latest = nowMs - 60_000;
  if (at > latest) at = Math.max(dayStart, latest);
  return new Date(at).toISOString();
}
