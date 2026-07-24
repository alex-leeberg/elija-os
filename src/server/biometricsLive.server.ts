/**
 * Read surface for the LiveBiometricsCard + HealthDetailDrawer on /admin/live.
 *
 * `getLiveBiometricsState` — compact payload for the always-visible card:
 *   - last 60 min HR sparkline
 *   - latest HR, SpO2, HRV, sleep score
 *   - morning readiness score + cap
 *   - last spike timestamp
 *
 * `getLiveBiometricsDetail` — heavier payload for the drawer:
 *   - 24h HR series, 24h SpO2 series, 14d HRV series, 7-night sleep totals
 *   - recent biometric agent_thoughts ("AI learnings")
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { computeMorningReadiness } from "@/lib/health/morningReadiness";

export type LiveHrSample = { observedAt: string; bpm: number };

export type LiveBiometricsState = {
  samples: LiveHrSample[];
  latestBpm: number | null;
  latestAt: string | null;
  latestSpo2: number | null;
  latestSpo2At: string | null;
  latestHrv: number | null;
  latestHrvAt: string | null;
  sleepMinutes: number | null;
  sleepScore: number | null;
  readiness: { score: number; cap: "low" | "normal" | "high" } | null;
  lastSpikeAt: string | null;
  spikeToday: boolean;
};

export type LiveBiometricsDetail = {
  hr24h: { observedAt: string; bpm: number }[];
  spo224h: { observedAt: string; pct: number }[];
  hrv14d: { day: string; ms: number }[];
  sleep7d: { day: string; minutes: number; score: number | null }[];
  learnings: {
    id: string;
    occurredAt: string;
    summary: string;
    eventType: string | null;
  }[];
  lastSyncAt: string | null;
};

async function metricIds(): Promise<Record<string, string>> {
  const { data } = await supabaseAdmin
    .from("health_metric_types")
    .select("id, key")
    .in("key", ["heart_rate", "spo2", "hrv", "sleep_score", "sleep_phase"]);
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as Array<{ id: string; key: string }>) {
    out[r.key] = r.id;
  }
  return out;
}

async function latestObservation(
  familyId: string,
  metricId: string,
  sinceIso: string,
): Promise<{ value: number; observedAt: string } | null> {
  const { data } = await (supabaseAdmin as any)
    .from("health_observations")
    .select("value_numeric, observed_at")
    .eq("family_id", familyId)
    .eq("metric_type_id", metricId)
    .eq("is_deleted", false)
    .gte("observed_at", sinceIso)
    .order("observed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data || data.value_numeric == null) return null;
  return {
    value: Number(data.value_numeric),
    observedAt: data.observed_at as string,
  };
}

export async function getLiveBiometricsState(
  accessToken: string,
): Promise<LiveBiometricsState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const familyId = admin.familyId;
  const ids = await metricIds();

  // HR sparkline (last 60 min)
  let samples: LiveHrSample[] = [];
  if (ids.heart_rate) {
    const sinceIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const obs = await (supabaseAdmin as any)
      .from("health_observations")
      .select("observed_at, value_numeric")
      .eq("family_id", familyId)
      .eq("metric_type_id", ids.heart_rate)
      .eq("is_deleted", false)
      .gte("observed_at", sinceIso)
      .order("observed_at", { ascending: true })
      .limit(500);
    samples = ((obs.data ?? []) as Array<{ observed_at: string; value_numeric: number }>)
      .map((r) => ({ observedAt: r.observed_at, bpm: Number(r.value_numeric) }))
      .filter((s) => Number.isFinite(s.bpm));
  }
  const latestHr = samples.length > 0 ? samples[samples.length - 1] : null;

  const lookback24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const lookback36h = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString();

  const [spo2Latest, hrvLatest, sleepScoreLatest] = await Promise.all([
    ids.spo2 ? latestObservation(familyId, ids.spo2, lookback24h) : Promise.resolve(null),
    ids.hrv ? latestObservation(familyId, ids.hrv, lookback36h) : Promise.resolve(null),
    ids.sleep_score
      ? latestObservation(familyId, ids.sleep_score, lookback36h)
      : Promise.resolve(null),
  ]);

  // Sleep total minutes from the nightly rollup (sleep_circadian_signals_daily).
  // Reading the rollup means the UI shows last night's sleep as soon as
  // sleep-guardian has run (every 15 min) — no need to re-aggregate raw
  // phase rows here, and no schema-shape coupling to the ingest writer.
  let sleepMinutes: number | null = null;
  const deepMinutes: number | null = null;
  {
    const todayBerlin = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const { data: rollups } = await (supabaseAdmin as any)
      .from("sleep_circadian_signals_daily")
      .select("day_date, sleep_minutes")
      .eq("family_id", familyId)
      .lte("day_date", todayBerlin)
      .order("day_date", { ascending: false })
      .limit(2);
    const latest = ((rollups ?? []) as Array<{ day_date: string; sleep_minutes: number | null }>)
      .find((r) => (r.sleep_minutes ?? 0) > 0);
    if (latest) sleepMinutes = Number(latest.sleep_minutes);
  }

  // HRV 14d baseline for readiness
  let hrvBaseline: number | null = null;
  if (ids.hrv) {
    const since14 = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const { data: hrvRows } = await (supabaseAdmin as any)
      .from("health_observations")
      .select("value_numeric")
      .eq("family_id", familyId)
      .eq("metric_type_id", ids.hrv)
      .eq("is_deleted", false)
      .gte("observed_at", since14);
    const vals = ((hrvRows ?? []) as Array<{ value_numeric: number | null }>)
      .map((r) => Number(r.value_numeric))
      .filter((v) => Number.isFinite(v));
    if (vals.length >= 3) {
      hrvBaseline = vals.reduce((a, b) => a + b, 0) / vals.length;
    }
  }

  const readiness =
    sleepMinutes != null || sleepScoreLatest != null || hrvLatest != null
      ? (() => {
          const r = computeMorningReadiness({
            sleepMinutes,
            deepMinutes,
            sleepScore: sleepScoreLatest?.value ?? null,
            hrvLast: hrvLatest?.value ?? null,
            hrvBaseline,
          });
          return { score: r.score, cap: r.cap };
        })()
      : null;

  // Most recent high-HR alarm
  const spikeRes = await (supabaseAdmin as any)
    .from("family_events")
    .select("occurred_at")
    .eq("family_id", familyId)
    .eq("event_type", "biometric_alarm_health_high_hr")
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const lastSpikeAt = (spikeRes.data?.occurred_at as string | undefined) ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const spikeToday = lastSpikeAt ? lastSpikeAt.slice(0, 10) === today : false;

  return {
    samples,
    latestBpm: latestHr?.bpm ?? null,
    latestAt: latestHr?.observedAt ?? null,
    latestSpo2: spo2Latest?.value ?? null,
    latestSpo2At: spo2Latest?.observedAt ?? null,
    latestHrv: hrvLatest?.value ?? null,
    latestHrvAt: hrvLatest?.observedAt ?? null,
    sleepMinutes,
    sleepScore: sleepScoreLatest?.value ?? null,
    readiness,
    lastSpikeAt,
    spikeToday,
  };
}

export async function getLiveBiometricsDetail(
  accessToken: string,
): Promise<LiveBiometricsDetail> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const familyId = admin.familyId;
  const ids = await metricIds();

  const since24 = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [hrRows, spo2Rows, hrvRows, sleepRollupRows, learningRows] = await Promise.all([
    ids.heart_rate
      ? (supabaseAdmin as any)
          .from("health_observations")
          .select("observed_at, value_numeric")
          .eq("family_id", familyId)
          .eq("metric_type_id", ids.heart_rate)
          .eq("is_deleted", false)
          .gte("observed_at", since24)
          .order("observed_at", { ascending: true })
          .limit(2000)
      : Promise.resolve({ data: [] }),
    ids.spo2
      ? (supabaseAdmin as any)
          .from("health_observations")
          .select("observed_at, value_numeric")
          .eq("family_id", familyId)
          .eq("metric_type_id", ids.spo2)
          .eq("is_deleted", false)
          .gte("observed_at", since24)
          .order("observed_at", { ascending: true })
          .limit(500)
      : Promise.resolve({ data: [] }),
    ids.hrv
      ? (supabaseAdmin as any)
          .from("health_observations")
          .select("observed_at, value_numeric")
          .eq("family_id", familyId)
          .eq("metric_type_id", ids.hrv)
          .eq("is_deleted", false)
          .gte("observed_at", since14d)
          .order("observed_at", { ascending: true })
          .limit(500)
      : Promise.resolve({ data: [] }),
    // Read sleep totals straight from the nightly rollup table; the previous
    // raw-phase aggregation here didn't match the ingest schema.
    (supabaseAdmin as any)
      .from("sleep_circadian_signals_daily")
      .select("day_date, sleep_minutes, sleep_score_avg")
      .eq("family_id", familyId)
      .order("day_date", { ascending: false })
      .limit(7),
    (supabaseAdmin as any)
      .from("agent_thoughts")
      .select("id, occurred_at, summary, event_type")
      .eq("family_id", familyId)
      .or("event_type.ilike.%biometric%,event_type.ilike.health_%,summary.ilike.%stress%,summary.ilike.%spike%")
      .order("occurred_at", { ascending: false })
      .limit(8),
  ]);

  const hr24h = ((hrRows?.data ?? []) as Array<{ observed_at: string; value_numeric: number }>)
    .map((r) => ({ observedAt: r.observed_at, bpm: Number(r.value_numeric) }))
    .filter((s) => Number.isFinite(s.bpm));

  const spo224h = ((spo2Rows?.data ?? []) as Array<{ observed_at: string; value_numeric: number }>)
    .map((r) => ({ observedAt: r.observed_at, pct: Number(r.value_numeric) }))
    .filter((s) => Number.isFinite(s.pct));

  // HRV → daily mean
  const hrvByDay = new Map<string, number[]>();
  for (const r of (hrvRows?.data ?? []) as Array<{ observed_at: string; value_numeric: number }>) {
    const day = String(r.observed_at).slice(0, 10);
    const arr = hrvByDay.get(day) ?? [];
    arr.push(Number(r.value_numeric));
    hrvByDay.set(day, arr);
  }
  const hrv14d = Array.from(hrvByDay.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, arr]) => ({
      day,
      ms: arr.reduce((s, v) => s + v, 0) / arr.length,
    }));

  // Sleep totals per night — from the nightly rollup, indexed by day_date.
  const sleep7d = ((sleepRollupRows?.data ?? []) as Array<{
    day_date: string;
    sleep_minutes: number | null;
    sleep_score_avg: number | null;
  }>)
    .slice()
    .sort((a, b) => (a.day_date < b.day_date ? -1 : 1))
    .map((r) => ({
      day: r.day_date,
      minutes: Math.round(Number(r.sleep_minutes ?? 0)),
      score: r.sleep_score_avg == null ? null : Number(r.sleep_score_avg),
    }));

  const learnings = ((learningRows?.data ?? []) as Array<{
    id: string;
    occurred_at: string;
    summary: string | null;
    event_type: string | null;
  }>)
    .filter((r) => (r.summary ?? "").trim().length > 0)
    .map((r) => ({
      id: r.id,
      occurredAt: r.occurred_at,
      summary: r.summary as string,
      eventType: r.event_type,
    }));

  const lastSyncAt =
    hr24h.length > 0
      ? hr24h[hr24h.length - 1].observedAt
      : spo224h.length > 0
        ? spo224h[spo224h.length - 1].observedAt
        : null;

  return { hr24h, spo224h, hrv14d, sleep7d, learnings, lastSyncAt };
}
