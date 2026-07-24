/**
 * Phase 5 — Counterfactual Day Review cron.
 *
 * Runs nightly at 23:15 local. For every family, collects yesterday's planner
 * items, logbook entries, biometric summary and recent agent thoughts, then
 * asks Lovable AI Gateway "what would have helped today?". Stores the result
 * in `daily_retros` so the dashboard can render a warm RetroCard the next
 * morning. Idempotent per (family_id, retro_date).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { isAiPaused, withAiBudget } from "@/server/aiBudget.server";

const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
// Agentic Heart Overhaul D — nightly retro is structured + bounded → flash is plenty.
const MODEL = "google/gemini-2.5-flash";

type RetroResult = {
  summary: string;
  what_helped: string[];
  what_to_try_tomorrow: string[];
};

async function reviewFamily(familyId: string, retroDate: string): Promise<{
  ok: boolean;
  reason?: string;
  retro?: RetroResult;
}> {
  const client = supabaseAdmin as any;

  const sinceTs = `${retroDate}T00:00:00.000Z`;
  const untilTs = `${retroDate}T23:59:59.999Z`;

  const [{ data: planner }, { data: logbook }, { data: biometric }, { data: thoughts }] =
    await Promise.all([
      // v4 Slice C — Store-B read. Join planned_days(plan_date) instead of
      // hitting the decommissioned planner_items table.
      client
        .from("planned_day_items")
        .select(
          "completed_at, start_time, metadata, activity_concept_id, planned_days!inner(plan_date)",
        )
        .eq("family_id", familyId)
        .eq("planned_days.plan_date", retroDate)
        .eq("is_deleted", false)
        .limit(50),
      client
        .from("daily_logbook_entries")
        .select("sleep_rating, mood_rating, notes")
        .eq("family_id", familyId)
        .eq("entry_date", retroDate)
        .eq("is_deleted", false)
        .limit(20),
      client
        .from("activity_biometric_summary")
        .select("hr_avg, hr_max, hr_baseline_delta, stress_score, spike_count, duration_seconds, sample_count")
        .eq("family_id", familyId)
        .eq("occurred_on", retroDate)
        .limit(50),
      client
        .from("agent_thoughts")
        .select("trigger, event_type, summary, created_at")
        .eq("family_id", familyId)
        .gte("created_at", sinceTs)
        .lte("created_at", untilTs)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const inputs = {
    planner: planner ?? [],
    logbook: logbook ?? [],
    biometric: biometric ?? [],
    thoughts: thoughts ?? [],
  };

  const totalSignals =
    inputs.planner.length + inputs.logbook.length + inputs.biometric.length + inputs.thoughts.length;
  if (totalSignals === 0) return { ok: false, reason: "no-signals" };

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { ok: false, reason: "missing-LOVABLE_API_KEY" };

  const systemPrompt =
    "You are Elija's family operations co-pilot. Review yesterday's day for ONE autistic child. " +
    "Be warm, specific, never clinical. Reply ONLY via the structured tool call.";
  const userPrompt =
    `Date: ${retroDate}\n\nDATA (JSON):\n${JSON.stringify(inputs).slice(0, 12000)}`;

  const res = await fetch(AI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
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
            name: "submit_retro",
            description: "Submit the day review",
            parameters: {
              type: "object",
              properties: {
                summary: { type: "string" },
                what_helped: { type: "array", items: { type: "string" }, maxItems: 5 },
                what_to_try_tomorrow: { type: "array", items: { type: "string" }, maxItems: 5 },
              },
              required: ["summary", "what_helped", "what_to_try_tomorrow"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "submit_retro" } },
    }),
  });

  if (!res.ok) {
    return { ok: false, reason: `ai-${res.status}` };
  }
  const json = (await res.json()) as any;
  const callArgs = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!callArgs) return { ok: false, reason: "no-tool-call" };

  let parsed: RetroResult;
  try {
    parsed = JSON.parse(callArgs);
  } catch {
    return { ok: false, reason: "bad-json" };
  }

  await client
    .from("daily_retros")
    .upsert(
      {
        family_id: familyId,
        retro_date: retroDate,
        summary: parsed.summary?.slice(0, 2000) ?? "",
        what_helped: parsed.what_helped ?? [],
        what_to_try_tomorrow: parsed.what_to_try_tomorrow ?? [],
        raw_inputs: inputs,
        model: MODEL,
        generated_at: new Date().toISOString(),
        is_deleted: false,
      },
      { onConflict: "family_id,retro_date" },
    );

  return { ok: true, retro: parsed };
}

export const Route = createFileRoute("/api/public/cron/counterfactual-review")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("counterfactual_review", async () => {
          const client = supabaseAdmin as any;
          const yesterday = new Date(Date.now() - 24 * 3600_000).toISOString().slice(0, 10);

          // Kill-switch: only process families where the goal is enabled.
          const { data: enabledGoals } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "counterfactual_review")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const enabledFamilyIds = new Set(
            ((enabledGoals ?? []) as Array<{ family_id: string }>).map((g) => g.family_id),
          );
          if (enabledFamilyIds.size === 0) {
            return { reviewed: 0, skipped: 0, retro_date: yesterday, note: "all-disabled" };
          }

          let reviewed = 0;
          let skipped = 0;
          for (const familyId of enabledFamilyIds) {
            if (await isAiPaused(familyId)) { skipped++; continue; }
            const budgeted = await withAiBudget(familyId, "counterfactual_review", 2, async () =>
              reviewFamily(familyId, yesterday),
            );
            if (!budgeted.ok) { skipped++; continue; }
            if (budgeted.result.ok) reviewed++;
            else skipped++;
          }
          return { reviewed, skipped, retro_date: yesterday };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
