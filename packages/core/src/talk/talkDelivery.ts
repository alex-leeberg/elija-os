/**
 * talkDelivery — when may a talker sentence ring on a parent's phone?
 *
 * Two rules, both pure so they stay testable:
 *   1. Quiet hours: at night only an urgent sentence rings. Everything else is
 *      still recorded as a message, it just waits until the morning.
 *   2. Rate limit: repeated tapping must never turn into a barrage. Above the
 *      hourly budget only urgent sentences still ring.
 *
 * "Recorded" and "rings" are separate on purpose: the parent never loses a
 * sentence, they only lose the noise.
 */
import type { TalkUrgency } from "./talkSignals";

export type TalkDeliveryDecision = {
  /** Store the in-app message (always true — a sentence is never dropped). */
  record: true;
  /** Send the silent push to the parents' devices. */
  push: boolean;
  reason: "urgent" | "ok" | "quiet-hours" | "rate-limited";
};

export type TalkDeliveryInput = {
  urgency: TalkUrgency;
  /** Local wall-clock minutes since midnight in the family's timezone. */
  minuteOfDay: number;
  /** Quiet window in minutes since midnight; may wrap past midnight. */
  quietStartMinute: number | null;
  quietEndMinute: number | null;
  /** Pushes already sent for this family in the trailing hour. */
  pushesLastHour: number;
  /** Hourly budget for non-urgent sentences. */
  hourlyBudget?: number;
};

export const TALK_PUSH_HOURLY_BUDGET = 12;

/** Is this minute inside the quiet window (inclusive start, exclusive end)? */
export function isWithinQuietHours(
  minuteOfDay: number,
  startMinute: number | null,
  endMinute: number | null,
): boolean {
  if (startMinute === null || endMinute === null) return false;
  if (startMinute === endMinute) return false;
  return startMinute < endMinute
    ? minuteOfDay >= startMinute && minuteOfDay < endMinute
    : minuteOfDay >= startMinute || minuteOfDay < endMinute;
}

/** "22:00" / "22:00:00" → minutes since midnight. */
export function parseClockMinute(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function decideTalkDelivery(input: TalkDeliveryInput): TalkDeliveryDecision {
  if (input.urgency === "urgent") return { record: true, push: true, reason: "urgent" };
  if (isWithinQuietHours(input.minuteOfDay, input.quietStartMinute, input.quietEndMinute)) {
    return { record: true, push: false, reason: "quiet-hours" };
  }
  const budget = input.hourlyBudget ?? TALK_PUSH_HOURLY_BUDGET;
  if (input.pushesLastHour >= budget) {
    return { record: true, push: false, reason: "rate-limited" };
  }
  return { record: true, push: true, reason: "ok" };
}
