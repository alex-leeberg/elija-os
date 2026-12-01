/**
 * talkEnergyBooking — a Talker sentence becomes a real energy booking.
 *
 * First principles:
 *  - The CHILD books. No parent approval, no queue: the sentence lands on the
 *    account in the same second it is spoken.
 *  - Same currency as everything else (see `impactScale`): one step of the
 *    existing ladder, so −9 % for a draining sentence and +9 % when the child
 *    asks for support.
 *  - A child can never wreck the day with a thumb: the SAME sentence books at
 *    most once per 30 minutes, and at most 3 sentences book per hour. Blocked
 *    taps still speak and still appear as a bubble — they simply book nothing.
 *
 * Pure + React-free; tested in talkEnergyBooking.test.ts.
 */

/** Default magnitude when a hint carries no explicit amount. */
export const TALK_BOOKING_STEP = 9;
export const TALK_SAME_PHRASE_COOLDOWN_MS = 30 * 60 * 1000;
export const TALK_MAX_BOOKINGS_PER_HOUR = 3;

export type TalkEnergyHintLike = { delta: number } | null | undefined;

export type TalkBookingHistoryRow = {
  phraseId: string | null;
  /** ISO timestamp of that booking. */
  at: string;
};

export type TalkBookingDecision =
  | { status: "booked"; points: number }
  /** The sentence carries no energy meaning at all. */
  | { status: "none" }
  | { status: "throttled"; reason: "cooldown" | "hourly" };

/**
 * Signed points a hint would book, or null when the sentence is neutral.
 *
 * The hint carries the AMOUNT as well as the direction: a family may set a
 * sentence to 18 or 30 %, and the legacy ±1 form still means one step.
 */
export function talkBookingPoints(hint: TalkEnergyHintLike): number | null {
  if (!hint || typeof hint.delta !== "number" || !Number.isFinite(hint.delta) || hint.delta === 0) {
    return null;
  }
  const magnitude = Math.abs(hint.delta) <= 1 ? TALK_BOOKING_STEP : Math.round(Math.abs(hint.delta));
  return hint.delta > 0 ? magnitude : -magnitude;
}


export function decideTalkEnergyBooking(input: {
  hint: TalkEnergyHintLike;
  phraseId: string | null;
  /** Active (not undone) bookings of the recent past. */
  history: readonly TalkBookingHistoryRow[];
  now: Date;
}): TalkBookingDecision {
  const points = talkBookingPoints(input.hint);
  if (points == null) return { status: "none" };

  const nowMs = input.now.getTime();
  const recent = input.history.filter((row) => {
    const at = Date.parse(row.at);
    return Number.isFinite(at) && nowMs - at >= 0 && nowMs - at < 60 * 60 * 1000;
  });

  const sameRecently = input.history.some((row) => {
    if (!input.phraseId || row.phraseId !== input.phraseId) return false;
    const at = Date.parse(row.at);
    return Number.isFinite(at) && nowMs - at >= 0 && nowMs - at < TALK_SAME_PHRASE_COOLDOWN_MS;
  });
  if (sameRecently) return { status: "throttled", reason: "cooldown" };

  if (recent.length >= TALK_MAX_BOOKINGS_PER_HOUR) {
    return { status: "throttled", reason: "hourly" };
  }

  return { status: "booked", points };
}
