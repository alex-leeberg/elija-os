/**
 * Phase 4 — Executive Scaffolding cron.
 *
 * Every 5 min: for each family's active planned day, look at the next upcoming
 * planned_day_item and queue a kid_ui_nudges row 5 min before its start_time IF
 * its activity concept requires transition support OR has cognitive_load >= 4.
 * Idempotent via (family_id, payload->>'planner_item_id') check.
 *
 * v4 Slice C — reads directly from planned_day_items (Store B). Store A
 * (planner_items) is fully decommissioned.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

export const Route = createFileRoute("/api/public/cron/executive-scaffold")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const wrapped = await withGoalRun("executive_scaffolding", async () => {
          const client = supabaseAdmin as any;
          const now = new Date();
          const horizonStart = new Date(now.getTime() + 4 * 60_000).toISOString();
          const horizonEnd = new Date(now.getTime() + 10 * 60_000).toISOString();
          const today = now.toISOString().slice(0, 10);

          // Find upcoming planned_day_items in the next ~5min window across families.
          const { data: items } = await client
            .from("planned_day_items")
            .select(
              "id, family_id, activity_concept_id, start_time, completed_at, planned_days!inner(plan_date)",
            )
            .eq("planned_days.plan_date", today)
            .eq("is_deleted", false)
            .is("completed_at", null)
            .not("start_time", "is", null)
            .limit(200);

          const candidates: Array<{
            id: string;
            family_id: string;
            activity_concept_id: string | null;
            scheduledAt: Date;
          }> = [];
          for (const it of (items ?? []) as Array<{
            id: string;
            family_id: string;
            activity_concept_id: string | null;
            start_time: string;
            planned_days: { plan_date: string } | { plan_date: string }[] | null;
          }>) {
            const pd = Array.isArray(it.planned_days) ? it.planned_days[0] : it.planned_days;
            if (!pd?.plan_date) continue;
            const at = new Date(`${pd.plan_date}T${it.start_time}`);
            if (at.toISOString() >= horizonStart && at.toISOString() <= horizonEnd) {
              candidates.push({
                id: it.id,
                family_id: it.family_id,
                activity_concept_id: it.activity_concept_id,
                scheduledAt: at,
              });
            }
          }

          let queued = 0;
          for (const c of candidates) {
            if (!c.activity_concept_id) continue;
            const { data: concept } = await client
              .from("activity_concepts")
              .select("label, requires_transition_support, cognitive_load_int")
              .eq("id", c.activity_concept_id)
              .maybeSingle();
            const needsScaffold =
              concept?.requires_transition_support === true ||
              ((concept?.cognitive_load_int as number | null) ?? 0) >= 4;
            if (!needsScaffold) continue;

            // Idempotency: skip if a nudge for this planner item already exists.
            const { data: existing } = await client
              .from("kid_ui_nudges")
              .select("id")
              .eq("family_id", c.family_id)
              .contains("payload", { planner_item_id: c.id })
              .limit(1);
            if (existing && existing.length > 0) continue;

            const { error: insErr } = await client.from("kid_ui_nudges").insert({
              family_id: c.family_id,
              scheduled_for: new Date(c.scheduledAt.getTime() - 5 * 60_000).toISOString(),
              payload: {
                kind: "executive_scaffold",
                planner_item_id: c.id,
                concept_label: concept?.label ?? null,
                message: `Heads up — ${concept?.label ?? "next activity"} starts in 5 minutes. Let's get ready together.`,
              },
            });
            if (!insErr) queued++;
          }

          return { candidates: candidates.length, queued };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
