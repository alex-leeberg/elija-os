/**
 * Phase 9 — Shared biometric stress evaluator.
 *
 * Returns a per-family "is the kid currently dysregulated?" signal driven by
 * REAL physiological data (heart_rate baseline delta, HRV drop) plus the
 * pre-aggregated activity_biometric_summary rows. Replaces the older
 * kid_ui_nudge family_event proxy that the sensory_protection and
 * special_interest_infusion crons used to lean on.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type StressSignal = {
  elevated: boolean;
  reason:
    | "hr_baseline_delta"
    | "hrv_drop"
    | "abs_stress_score"
    | "abs_spike_count"
    | "kid_event_fallback"
    | "none";
  detail: Record<string, unknown>;
};

const HR_BASELINE_LOOKBACK_DAYS = 7;
const HR_RECENT_WINDOW_MIN = 10;
const HR_DELTA_THRESHOLD_BPM = 20;
const HRV_LOOKBACK_DAYS = 7;
const HRV_RECENT_WINDOW_MIN = 30;
const HRV_DROP_RATIO = 0.75; // recent < 75% of baseline = stress
const ABS_LOOKBACK_MIN = 60;

async function metricId(key: string): Promise<string | null> {
  const { data } = await (supabaseAdmin as any)
    .from("health_metric_types")
    .select("id")
    .eq("key", key)
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

async function rollingMean(
  familyId: string,
  metricKey: string,
  baselineDays: number,
  recentMin: number,
): Promise<{ baseline: number | null; recent: number | null }> {
  const id = await metricId(metricKey);
  if (!id) return { baseline: null, recent: null };
  const client = supabaseAdmin as any;
  const baselineFrom = new Date(Date.now() - baselineDays * 24 * 60 * 60_000).toISOString();
  const recentFrom = new Date(Date.now() - recentMin * 60_000).toISOString();
  const [baseRes, recentRes] = await Promise.all([
    client
      .from("health_observations")
      .select("value_numeric")
      .eq("family_id", familyId)
      .eq("metric_type_id", id)
      .eq("is_deleted", false)
      .gte("observed_at", baselineFrom)
      .lt("observed_at", recentFrom)
      .limit(1000),
    client
      .from("health_observations")
      .select("value_numeric")
      .eq("family_id", familyId)
      .eq("metric_type_id", id)
      .eq("is_deleted", false)
      .gte("observed_at", recentFrom)
      .limit(200),
  ]);
  const mean = (rows: Array<{ value_numeric: number | null }> | null) => {
    if (!rows?.length) return null;
    const vals = rows.map((r) => Number(r.value_numeric)).filter((v) => Number.isFinite(v));
    if (!vals.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };
  return { baseline: mean(baseRes.data), recent: mean(recentRes.data) };
}

/**
 * Evaluate live physiological stress for a family.
 * Returns the strongest signal (HR delta > HRV drop > pre-aggregated stress).
 * Falls back to a recent kid-UI / meltdown family_event only if no biometrics
 * are available at all (so the system degrades gracefully on first install).
 */
export async function evaluateBiometricStress(familyId: string): Promise<StressSignal> {
  const client = supabaseAdmin as any;

  // 1. HR baseline delta (real-time)
  const hr = await rollingMean(familyId, "heart_rate", HR_BASELINE_LOOKBACK_DAYS, HR_RECENT_WINDOW_MIN);
  if (hr.baseline !== null && hr.recent !== null) {
    const delta = hr.recent - hr.baseline;
    if (delta >= HR_DELTA_THRESHOLD_BPM) {
      return {
        elevated: true,
        reason: "hr_baseline_delta",
        detail: { baseline_bpm: Math.round(hr.baseline), recent_bpm: Math.round(hr.recent), delta_bpm: Math.round(delta) },
      };
    }
  }

  // 2. HRV drop (real-time)
  const hrv = await rollingMean(familyId, "hrv", HRV_LOOKBACK_DAYS, HRV_RECENT_WINDOW_MIN);
  if (hrv.baseline !== null && hrv.recent !== null && hrv.baseline > 0) {
    const ratio = hrv.recent / hrv.baseline;
    if (ratio <= HRV_DROP_RATIO) {
      return {
        elevated: true,
        reason: "hrv_drop",
        detail: { baseline_ms: Math.round(hrv.baseline), recent_ms: Math.round(hrv.recent), ratio: Number(ratio.toFixed(2)) },
      };
    }
  }

  // 3. Activity biometric summary (pre-aggregated, last 60min)
  const since = new Date(Date.now() - ABS_LOOKBACK_MIN * 60_000).toISOString();
  const { data: abs } = await client
    .from("activity_biometric_summary")
    .select("stress_score, spike_count, hr_baseline_delta, created_at")
    .eq("family_id", familyId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(20);
  for (const row of (abs ?? []) as Array<{ stress_score: number | null; spike_count: number | null; hr_baseline_delta: number | null }>) {
    if ((row.stress_score ?? 0) >= 0.6) {
      return { elevated: true, reason: "abs_stress_score", detail: { stress_score: row.stress_score } };
    }
    if ((row.spike_count ?? 0) >= 3) {
      return { elevated: true, reason: "abs_spike_count", detail: { spike_count: row.spike_count } };
    }
  }

  // 4. Fallback — only if no biometric stream exists at all.
  const haveAnyHr = hr.baseline !== null || hr.recent !== null;
  const haveAnyHrv = hrv.baseline !== null || hrv.recent !== null;
  const haveAbs = (abs ?? []).length > 0;
  if (!haveAnyHr && !haveAnyHrv && !haveAbs) {
    const eventFromIso = new Date(Date.now() - ABS_LOOKBACK_MIN * 60_000).toISOString();
    const { data: events } = await client
      .from("family_events")
      .select("event_type")
      .eq("family_id", familyId)
      .gte("occurred_at", eventFromIso)
      .in("event_type", ["meltdown", "kid_dysregulation", "agent_goal_alert"])
      .limit(1);
    if ((events ?? []).length > 0) {
      return { elevated: true, reason: "kid_event_fallback", detail: { source: "family_events" } };
    }
  }

  return { elevated: false, reason: "none", detail: {} };
}
