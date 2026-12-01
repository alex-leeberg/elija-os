/**
 * Morning charge of the energy account.
 *
 * Signals, in order of trust:
 *  1. Parent override (a tap on a segment) — always wins.
 *  2. Logbook: last night's sleep rating + mood rating (1..5 each) plus a
 *     multi-day burnout trend.
 *  3. Apple Health readiness (Beta) — blended 60/40 with the logbook value
 *     when present. Absent health data changes nothing.
 *
 * Pure + React-free; tested in dayStartCharge.test.ts.
 */

export type LogbookSignal = {
  /** 1 = terrible … 5 = great. */
  sleepRating: number | null;
  moodRating: number | null;
};

export type DayStartInput = {
  today: LogbookSignal;
  /** Previous days, most recent first (used for the burnout trend). */
  history?: LogbookSignal[];
  /** 0..100 readiness score from Apple Health, when set up. */
  readinessScore?: number | null;
  /** Parent tap override (0..100). */
  manualLevel?: number | null;
};

export type DayStartResult = {
  /** 0..100 integer. */
  charge: number;
  /** Reason codes, strongest first — UI maps them to i18n. */
  reasons: string[];
  source: "manual" | "logbook" | "logbook_health" | "default";
  /**
   * Display-only breakdown of the morning value, starting from 100. Sums to
   * `charge` (clamping is folded into the last part). Empty for manual/default.
   */
  components?: DayStartComponent[];
};

export type DayStartComponent = {
  kind: "sleep" | "mood" | "burnout" | "health";
  /** Logbook rating 1..5, or readiness 0..100 for `health`. */
  value: number;
  delta: number;
};

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

const SLEEP_PENALTY: Record<number, number> = { 1: 35, 2: 22, 3: 10, 4: 0, 5: -5 };
const MOOD_PENALTY: Record<number, number> = { 1: 20, 2: 12, 3: 5, 4: 0, 5: -3 };

const isWeak = (signal: LogbookSignal | undefined) =>
  !!signal &&
  ((signal.sleepRating != null && signal.sleepRating <= 2) ||
    (signal.moodRating != null && signal.moodRating <= 2));

export function computeDayStartCharge(input: DayStartInput): DayStartResult {
  if (input.manualLevel != null && Number.isFinite(input.manualLevel)) {
    return {
      charge: clamp(Math.round(input.manualLevel)),
      reasons: ["manual_override"],
      source: "manual",
    };
  }

  const reasons: string[] = [];
  const components: DayStartComponent[] = [];
  let charge = 100;
  let hasLogbook = false;

  const sleep = input.today.sleepRating;
  if (sleep != null && SLEEP_PENALTY[sleep] != null) {
    hasLogbook = true;
    charge -= SLEEP_PENALTY[sleep];
    components.push({ kind: "sleep", value: sleep, delta: -SLEEP_PENALTY[sleep] });
    if (sleep <= 2) reasons.push("sleep_poor");
    else if (sleep === 3) reasons.push("sleep_mixed");
    else if (sleep === 5) reasons.push("sleep_great");
  }

  const mood = input.today.moodRating;
  if (mood != null && MOOD_PENALTY[mood] != null) {
    hasLogbook = true;
    charge -= MOOD_PENALTY[mood];
    components.push({ kind: "mood", value: mood, delta: -MOOD_PENALTY[mood] });
    if (mood <= 2) reasons.push("mood_low");
    else if (mood === 5) reasons.push("mood_good");
  }

  // Burnout trend: three consecutive weak days (today + two before).
  const history = input.history ?? [];
  if (isWeak(input.today) && isWeak(history[0]) && isWeak(history[1])) {
    charge -= 15;
    components.push({ kind: "burnout", value: 3, delta: -15 });
    reasons.push("burnout_trend");
  }

  const unclamped = charge;
  charge = clamp(charge);
  if (charge !== unclamped && components.length > 0) {
    components[components.length - 1].delta += charge - unclamped;
  }

  const readiness = input.readinessScore;
  if (readiness != null && Number.isFinite(readiness)) {
    const blended = hasLogbook
      ? Math.round(charge * 0.6 + clamp(readiness) * 0.4)
      : clamp(Math.round(readiness));
    reasons.push(clamp(readiness) < charge ? "health_lowered" : "health_confirmed");
    const final = clamp(blended);
    const base = hasLogbook ? charge : 100;
    components.push({ kind: "health", value: clamp(Math.round(readiness)), delta: final - base });
    return { charge: final, reasons, source: "logbook_health", components };
  }

  if (!hasLogbook) {
    return { charge, reasons: ["no_signals"], source: "default" };
  }
  if (reasons.length === 0) reasons.push("logbook_neutral");
  return { charge, reasons, source: "logbook", components };
}
