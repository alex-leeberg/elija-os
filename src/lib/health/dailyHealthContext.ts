/**
 * Daily health context — pure aggregation layer.
 *
 * Inputs: raw `health_observations` rows + a nightly aggregate from
 * `sleep_circadian_signals_daily`. Outputs a single per-day struct that the
 * Agentic Brain, the history UI, and `getDailyReadiness` all consume.
 *
 * Lives under src/lib so it is React-free and Vitest-friendly. The server
 * shim (`dailyHealthContext.server.ts`) loads the raw data; this file only
 * does arithmetic.
 */

export type SleepNight = {
  sleepMinutes: number | null;
  sleepScoreAvg: number | null;
  /** Lower-case phase label that won the night, e.g. "core". */
  sleepPhaseDominant: string | null;
};

export type HealthObservationLite = {
  /** "heart_rate" | "spo2" | "hrv" | … */
  key: string;
  valueNumeric: number | null;
  observedAt: string;
};

export type DailyHealthContext = {
  day: string; // ISO date (YYYY-MM-DD)
  sleep: SleepNight;
  /** Mean SpO2 (%) across the sleep window for this night. null if no samples. */
  spo2NightAvg: number | null;
  /** Minimum SpO2 (%) across the sleep window for this night. */
  spo2NightMin: number | null;
  /** Latest HRV reading in the morning window (04:00–11:00 local of `day`). */
  hrvMorningLast: number | null;
  /** Mean of HRV across the previous 14 days (excluding `day`). */
  hrvBaseline14d: number | null;
  /** Sample count flags for trust scoring. */
  counts: {
    spo2: number;
    hrv: number;
    hr: number;
  };
};

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Build the per-day context. Time math here is intentionally UTC-naïve
 * for the morning HRV window — callers pass an ISO `day` and the function
 * uses the UTC midpoint. Berlin-local cutoffs are applied by the server
 * shim before passing observations in (it filters to `day-1 18:00 .. day 12:00`
 * Berlin), so the math here stays portable.
 */
export function buildDailyHealthContext(input: {
  day: string;
  sleep: SleepNight;
  /** Observations strictly between `day-1 18:00` and `day 12:00` Berlin. */
  nightObservations: HealthObservationLite[];
  /** HRV observations from the trailing 14 calendar days, excluding `day`. */
  hrvBaselineObservations: HealthObservationLite[];
}): DailyHealthContext {
  const spo2 = input.nightObservations
    .filter((o) => o.key === "spo2" && o.valueNumeric != null)
    .map((o) => o.valueNumeric as number);

  const hr = input.nightObservations
    .filter((o) => o.key === "heart_rate" && o.valueNumeric != null)
    .map((o) => o.valueNumeric as number);

  // HRV in the morning window: take the latest, since SDNN is a snapshot
  // not a continuous stream.
  const hrvMorning = input.nightObservations
    .filter((o) => o.key === "hrv" && o.valueNumeric != null)
    .sort((a, b) => (a.observedAt < b.observedAt ? -1 : 1));
  const hrvMorningLast =
    hrvMorning.length > 0
      ? (hrvMorning[hrvMorning.length - 1].valueNumeric as number)
      : null;

  const hrvBaselineValues = input.hrvBaselineObservations
    .filter((o) => o.key === "hrv" && o.valueNumeric != null)
    .map((o) => o.valueNumeric as number);

  return {
    day: input.day,
    sleep: input.sleep,
    spo2NightAvg: mean(spo2),
    spo2NightMin: spo2.length > 0 ? Math.min(...spo2) : null,
    hrvMorningLast,
    hrvBaseline14d: mean(hrvBaselineValues),
    counts: { spo2: spo2.length, hrv: hrvMorning.length, hr: hr.length },
  };
}

/**
 * Sum of minutes spent in a specific phase across the night.
 * Phase observations are 1-minute slices in HAE.
 */
export function phaseMinutes(
  phaseSlices: Array<{ phase: string; observedAt: string }>,
  phase: string,
): number {
  return phaseSlices.filter((s) => s.phase === phase).length;
}
