/**
 * Phase 10 — Brain-Rule Learner cron.
 *
 * Runs nightly at 23:45 (after `counterfactual-review`). For every family
 * where the goal is enabled, takes the last 7 daily retros + current
 * brain_rules and asks Lovable AI to propose ONE small, bounded patch to the
 * thresholds. The proposal is written to `ai_proposals` (task=
 * `brain_rule_proposal`, target_type=`brain_rules`) for the PO to approve in
 * one tap. Idempotent: skips families that already have a pending proposal.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { isAiPaused, withAiBudget } from "@/server/aiBudget.server";
import { BRAIN_RULES_BOUNDS, resolveBrainRules } from "@/server/brainRules.server";

const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

type Patch = Partial<{
  heartbeatMinutes: number;
  hrHighBpm: number;
  hrLowBpm: number;
  spo2LowPct: number;
  moodLowThreshold: number;
  eventThrottleMinutes: number;
  readinessLowThreshold: number;
  spo2NightLowPct: number;
}>;

function clampWithinBounds(patch: Patch, current: Record<string, number>): Patch {
  const out: Patch = {};
  for (const [key, raw] of Object.entries(patch)) {
    const k = key as keyof typeof BRAIN_RULES_BOUNDS;
    const b = BRAIN_RULES_BOUNDS[k];
    const n = Number(raw);
    if (!b || !Number.isFinite(n)) continue;
    const clamped = Math.max(b.min, Math.min(b.max, Math.round(n / b.step) * b.step));
    if (clamped !== current[k]) (out as any)[k] = clamped;
  }
  return out;
}

async function learnForFamily(familyId: string): Promise<{ ok: boolean; reason?: string }> {
  const client = supabaseAdmin as any;

  // Skip if there's already a pending brain_rule proposal for this family.
  const { data: existing } = await client
    .from("ai_proposals")
    .select("id")
    .eq("family_id", familyId)
    .eq("task", "brain_rule_proposal")
    .eq("target_type", "brain_rules")
    .eq("status", "pending")
    .eq("is_deleted", false)
    .limit(1)
    .maybeSingle();
  if (existing?.id) return { ok: false, reason: "pending-exists" };

  const { data: retros } = await client
    .from("daily_retros")
    .select("retro_date, summary, what_helped, what_to_try_tomorrow")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("retro_date", { ascending: false })
    .limit(7);
  if (!retros || retros.length === 0) return { ok: false, reason: "no-retros" };

  const current = await resolveBrainRules(familyId);

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { ok: false, reason: "missing-LOVABLE_API_KEY" };

  const systemPrompt =
    "You are Medo's Brain-Rule learner for ONE autistic child. Read the recent " +
    "daily retros and the family's current sensor thresholds. Propose AT MOST " +
    "ONE small, well-justified change (or none) to make tomorrow calmer. Stay " +
    "within bounds. Be conservative — small steps. If nothing meaningful to " +
    "change, return an empty patch. Speak warmly, like a trusted co-parent.";
  const userPrompt = JSON.stringify({
    current_rules: current,
    bounds: BRAIN_RULES_BOUNDS,
    recent_retros: retros,
  }).slice(0, 12000);

  const res = await fetch(AI_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "submit_brain_rule_proposal",
            description: "Propose a small Brain-rule patch (or empty)",
            parameters: {
              type: "object",
              properties: {
                rationale: { type: "string", maxLength: 600 },
                patch: {
                  type: "object",
                  properties: {
                    heartbeatMinutes: { type: "number" },
                    hrHighBpm: { type: "number" },
                    hrLowBpm: { type: "number" },
                    spo2LowPct: { type: "number" },
                    moodLowThreshold: { type: "number" },
                    eventThrottleMinutes: { type: "number" },
                    readinessLowThreshold: { type: "number" },
                    spo2NightLowPct: { type: "number" },
                  },
                  additionalProperties: false,
                },
              },
              required: ["rationale", "patch"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "submit_brain_rule_proposal" } },
    }),
  });
  if (!res.ok) return { ok: false, reason: `ai-${res.status}` };

  const json = (await res.json()) as any;
  const args = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) return { ok: false, reason: "no-tool-call" };

  let parsed: { rationale: string; patch: Patch };
  try {
    parsed = JSON.parse(args);
  } catch {
    return { ok: false, reason: "bad-json" };
  }

  const cleanPatch = clampWithinBounds(parsed.patch ?? {}, current as unknown as Record<string, number>);
  if (Object.keys(cleanPatch).length === 0) return { ok: false, reason: "empty-patch" };

  await client.from("ai_proposals").insert({
    family_id: familyId,
    source: "learning_engine",
    task: "brain_rule_proposal",
    target_type: "brain_rules",
    target_id: null,
    input_payload: { current_rules: current, retro_count: retros.length },
    proposed_patch: cleanPatch,
    rationale: (parsed.rationale ?? "").slice(0, 600),
    model: MODEL,
    status: "pending",
  });

  return { ok: true };
}

export const Route = createFileRoute("/api/public/cron/brain-rules-learner")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("brain_rule_learner", async () => {
          const client = supabaseAdmin as any;
          const { data: enabledGoals } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "brain_rule_learner")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const families = new Set(
            ((enabledGoals ?? []) as Array<{ family_id: string }>).map((g) => g.family_id),
          );
          if (families.size === 0) {
            return { proposed: 0, skipped: 0, note: "all-disabled" };
          }
          let proposed = 0;
          let skipped = 0;
          for (const fid of families) {
            if (await isAiPaused(fid)) { skipped++; continue; }
            const budgeted = await withAiBudget(fid, "brain_rule_learner", 1, async () =>
              learnForFamily(fid),
            );
            if (!budgeted.ok) { skipped++; continue; }
            if (budgeted.result.ok) proposed++;
            else skipped++;
          }
          return { proposed, skipped };
        });
        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
