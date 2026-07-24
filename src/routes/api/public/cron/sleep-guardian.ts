/**
 * Phase 7.1 — Sleep & Circadian Guardian (v4: Store B only).
 *
 * Every 15 minutes, for each family where the goal is enabled:
 *  1. Aggregates the last 14 nights of `sleep_phase` + `sleep_score`
 *     observations from `health_observations` into per-night totals.
 *  2. Upserts the rolling cache in `sleep_circadian_signals_daily` so the
 *     SleepRibbon UI can render without re-aggregating raw rows.
 *  3. Detects bedtime/sleep drift vs the trailing 7-night median:
 *       - sleep_minutes < 540 (9 h) for two consecutive nights, OR
 *       - drift_minutes_vs_7d > 45 for last night.
 *  4. On drift, inserts ONE sibling `planned_day_items` row pointing at the
 *     family's safe-space concept around the next morning's first item, same
 *     idempotent-via-metadata pattern as adaptive_replanning.
 *
 * Idempotency: before proposing, `purgeAiOriginTaggedItems` soft-deletes any
 * un-started, unlocked rows tagged `ai:sleep-guardian:<today>` from a prior
 * tick. Never deletes existing items. Honors the dashboard kill switch via
 * agent_goals.enabled. Wrapped in withGoalRun("sleep_circadian_guardian").
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { buildOriginTag } from "@/lib/planner/aiOriginIdempotency";
import { purgeAiOriginTaggedItems } from "@/server/plannedDay.server";
import { berlinDateISO } from "@/lib/time/berlinNow";

const SAFE_SPACE_CONCEPT_KEY = "safe-space";
const MIN_NIGHTLY_MINUTES = 540; // 9h
const DRIFT_THRESHOLD_MIN = 45;

type NightAgg = {
  day_date: string;
  sleep_minutes: number;
  sleep_score_avg: number | null;
  sleep_phase_dominant: string | null;
};

async function findSafeSpaceConceptId(familyId: string): Promise<string | null> {
  const client = supabaseAdmin as any;
  const { data: flagged } = await client
    .from("activity_concepts")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("default_safe_space", true)
    .limit(1)
    .maybeSingle();
  if (flagged?.id) return flagged.id as string;
  const { data: byKey } = await client
    .from("activity_concepts")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("concept_key", SAFE_SPACE_CONCEPT_KEY)
    .limit(1)
    .maybeSingle();
  return (byKey?.id as string | undefined) ?? null;
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function aggregateFamily(familyId: string): Promise<NightAgg[]> {
  const client = supabaseAdmin as any;
  const since = new Date(Date.now() - 14 * 86400_000).toISOString();

  // Map metric type ids
  const { data: types } = await client
    .from("health_metric_types")
    .select("id, key")
    .in("key", ["sleep_phase", "sleep_score"]);
  const phaseId = (types ?? []).find((t: any) => t.key === "sleep_phase")?.id;
  const scoreId = (types ?? []).find((t: any) => t.key === "sleep_score")?.id;
  if (!phaseId && !scoreId) return [];

  const { data: rows } = await client
    .from("health_observations")
    .select("metric_type_id, observed_at, value_numeric, value_text")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .in(
      "metric_type_id",
      [phaseId, scoreId].filter(Boolean),
    )
    .gte("observed_at", since)
    .limit(5000);

  // Group "sleep night" by the date of its midpoint, but rough proxy:
  // treat any sleep_phase observation as 1 minute (Apple Health typically
  // emits 1-minute slices). Bucket by the sleep-night-end day (the next
  // morning, which is the conventional "Tuesday slept" interpretation).
  const phaseCounts = new Map<string, Map<string, number>>(); // day -> phase -> minutes
  const scoreSums = new Map<string, { sum: number; n: number }>();

  for (const r of (rows ?? []) as any[]) {
    const observed = new Date(r.observed_at);
    // Sleep recorded between 18:00 and 12:00 next-day rolls into "next day"
    const local = observed;
    const hour = local.getUTCHours();
    const dayBucket = new Date(local);
    if (hour >= 18) dayBucket.setUTCDate(dayBucket.getUTCDate() + 1);
    const day = dayKey(dayBucket);

    if (r.metric_type_id === phaseId) {
      const phase = r.value_text || "asleep";
      if (!phaseCounts.has(day)) phaseCounts.set(day, new Map());
      const inner = phaseCounts.get(day)!;
      // Each row carries its slice duration in `value_numeric` (minutes)
      // after the apple-health ingest fix. Legacy rows have NULL → fall
      // back to 1 minute (the original 1-row-per-minute assumption).
      const minutes = Number(r.value_numeric);
      const addMin = Number.isFinite(minutes) && minutes > 0 ? minutes : 1;
      inner.set(phase, (inner.get(phase) ?? 0) + addMin);
    }
    if (r.metric_type_id === scoreId && r.value_numeric != null) {
      const cur = scoreSums.get(day) ?? { sum: 0, n: 0 };
      cur.sum += Number(r.value_numeric);
      cur.n += 1;
      scoreSums.set(day, cur);
    }
  }

  const days = new Set<string>([...phaseCounts.keys(), ...scoreSums.keys()]);
  const out: NightAgg[] = [];
  for (const day of days) {
    const phases = phaseCounts.get(day);
    let asleepMin = 0;
    let dominant: string | null = null;
    let dominantMin = -1;
    if (phases) {
      for (const [k, v] of phases) {
        // Treat any non-"awake"/"in_bed_awake" phase as asleep
        if (k !== "awake" && k !== "in_bed_awake") asleepMin += v;
        if (v > dominantMin) {
          dominantMin = v;
          dominant = k;
        }
      }
    }
    const score = scoreSums.get(day);
    out.push({
      day_date: day,
      sleep_minutes: asleepMin,
      sleep_score_avg: score && score.n > 0 ? score.sum / score.n : null,
      sleep_phase_dominant: dominant,
    });
  }
  out.sort((a, b) => (a.day_date < b.day_date ? -1 : 1));
  return out;
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

async function processFamily(familyId: string): Promise<{
  days_cached: number;
  alert_kind: string | null;
  proposed: number;
}> {
  const client = supabaseAdmin as any;
  const nights = await aggregateFamily(familyId);
  if (nights.length === 0) {
    return { days_cached: 0, alert_kind: null, proposed: 0 };
  }

  // Compute drift for the most recent night
  const last = nights[nights.length - 1];
  const trailing = nights.slice(-8, -1).map((n) => n.sleep_minutes).filter((v) => v > 0);
  const med = median(trailing);
  const drift = trailing.length >= 3 && last.sleep_minutes > 0
    ? Math.round(med - last.sleep_minutes) // positive = slept LESS than usual
    : 0;

  let alertKind: string | null = null;
  const lastTwo = nights.slice(-2).map((n) => n.sleep_minutes);
  const twoNightShortfall = lastTwo.length === 2 && lastTwo.every((m) => m > 0 && m < MIN_NIGHTLY_MINUTES);
  if (twoNightShortfall) alertKind = "two_short_nights";
  else if (Math.abs(drift) > DRIFT_THRESHOLD_MIN) alertKind = "bedtime_drift";

  // Upsert all nights into the cache
  const upserts = nights.map((n) => ({
    family_id: familyId,
    day_date: n.day_date,
    sleep_minutes: n.sleep_minutes,
    sleep_score_avg: n.sleep_score_avg,
    sleep_phase_dominant: n.sleep_phase_dominant,
    drift_minutes_vs_7d: n.day_date === last.day_date ? drift : null,
    alert_kind: n.day_date === last.day_date ? alertKind : null,
    computed_at: new Date().toISOString(),
  }));
  await client.from("sleep_circadian_signals_daily").upsert(upserts, {
    onConflict: "family_id,day_date",
  });

  // If alerting, propose a softer next-morning sibling once per day
  let proposed = 0;
  if (alertKind) {
    const today = berlinDateISO();
    const safeSpaceId = await findSafeSpaceConceptId(familyId);
    if (safeSpaceId) {
      // Find today's planned_day, then the first morning item (Store B).
      const { data: dayRow } = await client
        .from("planned_days")
        .select("id")
        .eq("family_id", familyId)
        .eq("plan_date", today)
        .eq("is_deleted", false)
        .maybeSingle();
      if (dayRow?.id) {
        const { data: morning } = await client
          .from("planned_day_items")
          .select("id, start_time")
          .eq("planned_day_id", dayRow.id)
          .eq("family_id", familyId)
          .eq("is_deleted", false)
          .not("start_time", "is", null)
          .lt("start_time", "11:00:00")
          .order("start_time", { ascending: true })
          .limit(1);
        const first = (morning ?? [])[0];
        if (first) {
          const parentStart = new Date(`${today}T${first.start_time}`);
          const siblingStart = new Date(parentStart.getTime() - 10 * 60_000);
          const hh = String(siblingStart.getHours()).padStart(2, "0");
          const mm = String(siblingStart.getMinutes()).padStart(2, "0");

          const { appendSystemPlannedItem } = await import("@/server/plannerSync.server");
          // Wipe any un-started/unlocked rows from a prior tick (15-min cadence
          // means we may have proposed earlier today already).
          await purgeAiOriginTaggedItems(familyId, today, "sleep-guardian");
          const result = await appendSystemPlannedItem({
            familyId,
            planDate: today,
            activityConceptId: safeSpaceId,
            conceptKey: SAFE_SPACE_CONCEPT_KEY,
            label: "Soft start — short night",
            symbol: "🌅",
            daySegment: "morning",
            startTime: `${hh}:${mm}:00`,
            minDurationSeconds: 5 * 60,
            source: "ai",
            isLocked: false,
            aiRationale: "Sleep guardian — short night / bedtime drift",
            metadata: {
              source: "ai",
              cognitive_load: 1,
              generated_by: "sleep_circadian_guardian",
              sleep_guardian_for: first.id,
              alert_kind: alertKind,
              drift_minutes: drift,
              last_sleep_minutes: last.sleep_minutes,
              display_title: "Soft start — short night",
              origin: buildOriginTag("sleep-guardian", today),
            },
            idempotencyMetadata: { key: "sleep_guardian_for", value: first.id },
          });
          if (result.ok && result.itemId) proposed = 1;
        }
      }
    }
  }

  return { days_cached: nights.length, alert_kind: alertKind, proposed };
}

export const Route = createFileRoute("/api/public/cron/sleep-guardian")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("sleep_circadian_guardian", async () => {
          const client = supabaseAdmin as any;
          const { data: enabledGoals } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "sleep_circadian_guardian")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const enabledFamilyIds = new Set(
            ((enabledGoals ?? []) as Array<{ family_id: string }>).map((g) => g.family_id),
          );
          if (enabledFamilyIds.size === 0) {
            return { scanned: 0, proposed: 0, skipped: "all-disabled" };
          }
          let scanned = 0;
          let proposed = 0;
          let alerted = 0;
          for (const familyId of enabledFamilyIds) {
            scanned++;
            const out = await processFamily(familyId);
            proposed += out.proposed;
            if (out.alert_kind) alerted++;
          }
          return { scanned, proposed, alerted };
        });
        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
