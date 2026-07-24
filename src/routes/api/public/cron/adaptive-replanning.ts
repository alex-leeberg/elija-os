/**
 * Phase 5 — Adaptive Re-planning cron (v4: Store B only).
 *
 * Runs every 10 minutes. For each family where the agent goal
 * `adaptive_replanning` is enabled:
 *  - Reads the currently-active `planned_day_items` row for today (un-started,
 *    not deleted, with a fixed start_time within ±15 min of now).
 *  - Looks at HR/SpO2 in the last 30 min for dysregulation (mean HR > 130
 *    sustained or SpO2 < 92).
 *  - Looks at recent family_events of severity high/critical in the last 30 min.
 *  - If dysregulation is detected mid-activity, AND no recent AI sibling
 *    already exists for this slot:
 *      1. Inserts a sibling `planned_day_items` row pointing at the family's
 *         "safe-space" activity_concept (a calming reset). AI provenance lives
 *         in `metadata.source = 'ai'`, `metadata.cognitive_load = 1`, etc.
 *      2. Enqueues a kid_ui_nudges row offering the calming alternative.
 *
 * Idempotency: before proposing, `purgeAiOriginTaggedItems` soft-deletes any
 * un-started, unlocked rows tagged `ai:adaptive-replanning:<today>` from a
 * prior tick. Per-parent idempotency is then enforced via the
 * `metadata.adaptive_replan_for` probe in `appendSystemPlannedItem`. Honors
 * the dashboard kill-switch via a per-family `agent_goals.enabled` lookup.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { buildOriginTag } from "@/lib/planner/aiOriginIdempotency";
import { purgeAiOriginTaggedItems } from "@/server/plannedDay.server";

const HR_DYSREG_THRESHOLD = 130;
const SPO2_DYSREG_THRESHOLD = 92;
const SAFE_SPACE_CONCEPT_KEY = "safe-space";

async function findSafeSpaceConceptId(familyId: string): Promise<string | null> {
  const client = supabaseAdmin as any;
  // Prefer a concept explicitly flagged default_safe_space; fall back to the
  // canonical concept_key used in seeded families.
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

async function processFamily(familyId: string, now: Date): Promise<{
  proposed: number;
  reason?: string;
}> {
  const client = supabaseAdmin as any;
  const today = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 30 * 60_000).toISOString();

  // 1. find currently-active item from Store B (planned_day_items joined to today's planned_day)
  const { data: dayRow } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", today)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!dayRow?.id) return { proposed: 0, reason: "no-planned-day" };

  const { data: items } = await client
    .from("planned_day_items")
    .select("id, start_time, metadata")
    .eq("planned_day_id", dayRow.id)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .is("completed_at", null)
    .not("start_time", "is", null)
    .limit(50);

  const candidates = ((items ?? []) as any[]).filter((it) => {
    const at = new Date(`${today}T${it.start_time}`).getTime();
    return Math.abs(at - now.getTime()) < 15 * 60_000;
  });
  if (candidates.length === 0) return { proposed: 0, reason: "no-active-item" };

  // 2. dysregulation signal
  const [hrTypes, eventsRes] = await Promise.all([
    client
      .from("health_metric_types")
      .select("id, key")
      .in("key", ["heart_rate", "spo2"]),
    client
      .from("family_events")
      .select("id, severity, event_type, occurred_at")
      .eq("family_id", familyId)
      .gte("occurred_at", since)
      .in("severity", ["high", "critical"])
      .limit(20),
  ]);
  const hrId = (hrTypes?.data ?? []).find((t: any) => t.key === "heart_rate")?.id;
  const spo2Id = (hrTypes?.data ?? []).find((t: any) => t.key === "spo2")?.id;

  let avgHr: number | null = null;
  let minSpo2: number | null = null;
  if (hrId) {
    const { data: hrRows } = await client
      .from("health_observations_minute")
      .select("avg_value")
      .eq("family_id", familyId)
      .eq("metric_type_id", hrId)
      .gte("bucket_minute", since)
      .limit(40);
    const vals = ((hrRows ?? []) as any[]).map((r) => Number(r.avg_value)).filter(Number.isFinite);
    if (vals.length >= 5) avgHr = vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  if (spo2Id) {
    const { data: spo2Rows } = await client
      .from("health_observations_minute")
      .select("avg_value")
      .eq("family_id", familyId)
      .eq("metric_type_id", spo2Id)
      .gte("bucket_minute", since)
      .limit(40);
    const vals = ((spo2Rows ?? []) as any[]).map((r) => Number(r.avg_value)).filter(Number.isFinite);
    if (vals.length >= 5) minSpo2 = Math.min(...vals);
  }
  const highSeverityEvents = (eventsRes?.data ?? []).length;
  const dysreg =
    (avgHr !== null && avgHr > HR_DYSREG_THRESHOLD) ||
    (minSpo2 !== null && minSpo2 < SPO2_DYSREG_THRESHOLD) ||
    highSeverityEvents > 0;
  if (!dysreg) return { proposed: 0, reason: "no-dysregulation" };

  // 3. need a calming concept to point the sibling at
  const safeSpaceId = await findSafeSpaceConceptId(familyId);
  if (!safeSpaceId) return { proposed: 0, reason: "no-safe-space-concept" };

  // 4. propose sibling — idempotent per parent (via planned_day_items metadata probe)
  // First, wipe any un-started/unlocked rows from a prior tick so we don't
  // accumulate duplicates across runs.
  await purgeAiOriginTaggedItems(familyId, today, "adaptive-replanning");
  const { appendSystemPlannedItem } = await import("@/server/plannerSync.server");
  let proposed = 0;
  for (const parent of candidates) {
    // Compute sibling start: 5 min after parent.start_time
    const parentStart = new Date(`${today}T${parent.start_time}`);
    const siblingStart = new Date(parentStart.getTime() + 5 * 60_000);
    const hh = String(siblingStart.getHours()).padStart(2, "0");
    const mm = String(siblingStart.getMinutes()).padStart(2, "0");

    const result = await appendSystemPlannedItem({
      familyId,
      planDate: today,
      activityConceptId: safeSpaceId,
      conceptKey: SAFE_SPACE_CONCEPT_KEY,
      label: "Calming reset",
      symbol: "🌿",
      daySegment: "afternoon",
      startTime: `${hh}:${mm}:00`,
      minDurationSeconds: 5 * 60,
      source: "ai",
      isLocked: false,
      aiRationale: "Adaptive replanning — dysregulation detected",
      metadata: {
        source: "ai",
        cognitive_load: 1,
        adaptive_replan_for: parent.id,
        drivers: {
          avg_hr: avgHr,
          min_spo2: minSpo2,
          high_severity_events: highSeverityEvents,
        },
        generated_by: "adaptive_replanning",
        display_title: "Calming reset",
        origin: buildOriginTag("adaptive-replanning", today),
      },
      idempotencyMetadata: { key: "adaptive_replan_for", value: parent.id },
    });
    if (!result.ok || !result.itemId) continue;
    proposed++;

    await client.from("kid_ui_nudges").insert({
      family_id: familyId,
      scheduled_for: new Date().toISOString(),
      payload: {
        kind: "adaptive_replan",
        parent_planned_day_item_id: parent.id,
        sibling_planned_day_item_id: result.itemId,
        message: "Let's take a small reset together — a quiet minute first, then we keep going.",
      },
    });
  }
  return { proposed };
}

export const Route = createFileRoute("/api/public/cron/adaptive-replanning")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("adaptive_replanning", async () => {
          const client = supabaseAdmin as any;
          const now = new Date();

          // Kill-switch: only process families where the goal is enabled.
          const { data: enabledGoals } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "adaptive_replanning")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const enabledFamilyIds = new Set(
            ((enabledGoals ?? []) as Array<{ family_id: string }>).map((g) => g.family_id),
          );
          if (enabledFamilyIds.size === 0) {
            return { scanned: 0, proposed: 0, skipped: "all-disabled" };
          }

          let proposedTotal = 0;
          let scanned = 0;
          for (const familyId of enabledFamilyIds) {
            scanned++;
            const out = await processFamily(familyId, now);
            proposedTotal += out.proposed;
          }
          return { scanned, proposed: proposedTotal };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
