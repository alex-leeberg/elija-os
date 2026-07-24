/**
 * Server shim for buildDailyHealthContext — loads raw data, then defers
 * all math to the pure helper in dailyHealthContext.ts. Keep this file
 * thin so the math stays unit-testable without a DB.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import {
  buildDailyHealthContext,
  type DailyHealthContext,
  type HealthObservationLite,
} from "./dailyHealthContext";

/**
 * `day` is an ISO date (YYYY-MM-DD) interpreted as a Berlin calendar day.
 * Night window: Berlin `day-1 18:00` → `day 12:00` (covers sleep + morning HRV).
 */
export async function loadDailyHealthContext(
  familyId: string,
  day: string,
): Promise<DailyHealthContext> {
  const client = supabaseAdmin as any;

  // Compute the Berlin-anchored window as UTC ISO strings. Berlin is UTC+1
  // (CET) or UTC+2 (CEST); we use a generous +1h pad so the math here doesn't
  // need TZ DB lookups for the cron path.
  const dayStartUtc = new Date(`${day}T00:00:00Z`);
  const nightStart = new Date(dayStartUtc.getTime() - 6 * 3600_000).toISOString(); // ~prev day 18:00 Berlin
  const nightEnd = new Date(dayStartUtc.getTime() + 11 * 3600_000).toISOString(); // ~day 12:00 Berlin

  const baselineStart = new Date(dayStartUtc.getTime() - 14 * 86400_000).toISOString();
  const baselineEnd = nightStart;

  const [
    { data: nightObs },
    { data: baselineObs },
    { data: sleepRow },
  ] = await Promise.all([
    client
      .from("health_observations")
      .select("value_numeric, observed_at, metric_type:health_metric_types!inner(key)")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .gte("observed_at", nightStart)
      .lt("observed_at", nightEnd)
      .in("metric_type.key", ["heart_rate", "spo2", "hrv"]),
    client
      .from("health_observations")
      .select("value_numeric, observed_at, metric_type:health_metric_types!inner(key)")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .gte("observed_at", baselineStart)
      .lt("observed_at", baselineEnd)
      .eq("metric_type.key", "hrv"),
    client
      .from("sleep_circadian_signals_daily")
      .select("sleep_minutes, sleep_score_avg, sleep_phase_dominant")
      .eq("family_id", familyId)
      .eq("day_date", day)
      .maybeSingle(),
  ]);

  const toLite = (rows: any[] | null): HealthObservationLite[] =>
    (rows ?? []).map((r) => ({
      key: r.metric_type?.key as string,
      valueNumeric: r.value_numeric == null ? null : Number(r.value_numeric),
      observedAt: r.observed_at as string,
    }));

  return buildDailyHealthContext({
    day,
    sleep: {
      sleepMinutes: sleepRow?.sleep_minutes ?? null,
      sleepScoreAvg: sleepRow?.sleep_score_avg == null ? null : Number(sleepRow.sleep_score_avg),
      sleepPhaseDominant: sleepRow?.sleep_phase_dominant ?? null,
    },
    nightObservations: toLite(nightObs),
    hrvBaselineObservations: toLite(baselineObs),
  });
}
