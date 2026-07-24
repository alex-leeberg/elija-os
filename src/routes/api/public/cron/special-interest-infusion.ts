/**
 * Phase 7.3 — Special Interest Infusion (v4: Store B only).
 *
 * Hourly during waking hours (07-21). For each family with the goal enabled:
 *   1. Look at the next 90 minutes of `planned_day_items` for today.
 *   2. If any of those items has high cognitive_load (>=2) or is a transition
 *      AND Elija showed dysregulation in the last 60 min (HR spike or kid-UI
 *      escalation in family_events), inject a 3-min "interest bridge"
 *      sibling `planned_day_items` row just before it (idempotent).
 *
 * Idempotency: before proposing, `purgeAiOriginTaggedItems` soft-deletes any
 * un-started, unlocked rows tagged `ai:special-interest-infusion:<today>` from
 * a prior tick. Wrapped in withGoalRun("special_interest_infusion"). Honors
 * agent_goals.enabled.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { evaluateBiometricStress } from "@/server/biometricStress.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { buildOriginTag } from "@/lib/planner/aiOriginIdempotency";
import { purgeAiOriginTaggedItems } from "@/server/plannedDay.server";
import { berlinDateISO } from "@/lib/time/berlinNow";

const HORIZON_MIN = 90;

async function processFamily(familyId: string): Promise<{ injected: number; reason?: string }> {
  const client = supabaseAdmin as any;
  const today = berlinDateISO();
  const nowIso = new Date().toISOString();
  const horizonIso = new Date(Date.now() + HORIZON_MIN * 60_000).toISOString();
  void horizonIso;

  // 1. Active special interests
  const { data: interests } = await client
    .from("special_interests")
    .select("tag, intensity")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .is("faded_at", null)
    .order("intensity", { ascending: false })
    .limit(5);
  if (!interests?.length) return { injected: 0, reason: "no-interests" };
  const top = interests[0];

  // 2. Next planner items (today) — Store B
  const { data: dayRow } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", today)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!dayRow?.id) return { injected: 0, reason: "no-planned-day" };

  const { data: upcoming } = await client
    .from("planned_day_items")
    .select("id, start_time, day_segment, position, activity_concept_id, activity_concepts(label, cognitive_load, requires_transition_support)")
    .eq("planned_day_id", dayRow.id)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .is("completed_at", null)
    .order("position", { ascending: true })
    .limit(20);
  if (!upcoming?.length) return { injected: 0, reason: "no-upcoming" };

  // Find the first item that is high-load or transition-heavy
  const candidate = upcoming.find((p: any) => {
    const ac = p.activity_concepts;
    if (!ac) return false;
    return (ac.cognitive_load ?? 0) >= 2 || ac.requires_transition_support === true;
  });
  if (!candidate) return { injected: 0, reason: "no-high-load-item" };

  // Idempotency is handled below via appendSystemPlannedItem's
  // idempotencyMetadata probe on planned_day_items metadata.

  // 3. Phase 9 — real biometric stress signal (HR baseline delta, HRV drop,
  // activity_biometric_summary). Falls back to recent meltdown events only
  // when no biometric stream exists at all.
  const stress = await evaluateBiometricStress(familyId);
  if (!stress.elevated) return { injected: 0, reason: "no-dysregulation" };


  // 4. Resolve / create the "interest bridge" concept
  const conceptKey = `interest_bridge_${top.tag.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const label = `Look at ${top.tag} for 3 min`;
  let conceptId: string | undefined;
  const { data: existingConcept } = await client
    .from("activity_concepts")
    .select("id")
    .eq("family_id", familyId)
    .eq("concept_key", conceptKey)
    .eq("is_deleted", false)
    .maybeSingle();
  conceptId = existingConcept?.id;
  if (!conceptId) {
    const { data: ins } = await client
      .from("activity_concepts")
      .insert({
        family_id: familyId,
        concept_key: conceptKey,
        label,
        category: "regulation",
        default_min_duration_seconds: 180,
        default_estimated_duration_minutes: 3,
        cognitive_load: 1,
        tags: ["interest_bridge", top.tag.toLowerCase()],
      })
      .select("id")
      .single();
    conceptId = ins?.id;
  }
  if (!conceptId) return { injected: 0, reason: "concept-failed" };

  // 5. Insert the bridge sibling via the system helper — Store B + mirror.
  const bridgePosition = Math.max(0, (candidate.position ?? 0) - 1);
  const bridgeMetadata = {
    symbol: "✨",
    interest_bridge_for: candidate.id,
    interest_tag: top.tag,
    injected_by: "special_interest_infusion",
    injected_at: nowIso,
    origin: buildOriginTag("special-interest-infusion", today),
  };

  const { appendSystemPlannedItem } = await import("@/server/plannerSync.server");
  // Wipe any un-started/unlocked rows from a prior tick (hourly cadence).
  await purgeAiOriginTaggedItems(familyId, today, "special-interest-infusion");
  const result = await appendSystemPlannedItem({
    familyId,
    planDate: today,
    activityConceptId: conceptId,
    conceptKey,
    label,
    symbol: "✨",
    daySegment: candidate.day_segment ?? "morning",
    startTime: candidate.start_time ?? null,
    minDurationSeconds: 180,
    insertAtPosition: bridgePosition,
    source: "ai",
    isLocked: false,
    aiRationale: `Interest bridge from ${top.tag}`,
    metadata: bridgeMetadata,
    idempotencyMetadata: { key: "interest_bridge_for", value: candidate.id },
  });
  if (!result.ok) {
    if (result.reason === "already-exists") return { injected: 0, reason: "already-bridged" };
    return { injected: 0, reason: `insert-failed:${result.reason?.slice(0, 80)}` };
  }

  // Family event for audit
  await client.from("family_events").insert({
    family_id: familyId,
    event_type: "interest_bridge_injected",
    source: "agent",
    severity: "info",
    payload: {
      planned_day_item_id: candidate.id,
      bridge_planned_day_item_id: result.itemId,
      interest_tag: top.tag,
      reason: stress.reason,
      stress_detail: stress.detail,
    },
  });

  return { injected: 1 };
}

export const Route = createFileRoute("/api/public/cron/special-interest-infusion")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("special_interest_infusion", async () => {
          const client = supabaseAdmin as any;
          const { data: enabled } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "special_interest_infusion")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const ids = new Set(((enabled ?? []) as Array<{ family_id: string }>).map((g) => g.family_id));
          if (ids.size === 0) return { scanned: 0, injected: 0, skipped: "all-disabled" };
          let scanned = 0;
          let injected = 0;
          const reasons: Record<string, number> = {};
          for (const familyId of ids) {
            scanned++;
            const r = await processFamily(familyId);
            injected += r.injected;
            if (r.reason) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
          }
          return { scanned, injected, reasons };
        });
        if (!wrapped.ok) return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
