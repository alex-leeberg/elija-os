/**
 * Phase 4 → Phase 9 — Sensory / Contextual Protection cron.
 *
 * Every 3 min: evaluate live physiological stress (HR baseline delta, HRV
 * drop, activity_biometric_summary) per family. If elevated and we haven't
 * already prompted in the last hour, queue a regulation `kid_ui_nudges` row
 * and record a `sensory_protection_triggered` family_event for audit.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { evaluateBiometricStress } from "@/server/biometricStress.server";
import { withGoalRun } from "@/server/agentWatchdog.server";

export const Route = createFileRoute("/api/public/cron/sensory-protection")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("sensory_protection", async () => {
          const client = supabaseAdmin as any;
          const cooldown = new Date(Date.now() - 60 * 60_000).toISOString();

          // Scope to families with the goal enabled.
          const { data: enabled } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "sensory_protection")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const families = new Set<string>(
            ((enabled ?? []) as Array<{ family_id: string }>).map((g) => g.family_id),
          );
          if (families.size === 0) return { scanned: 0, queued: 0, skipped: "all-disabled" };

          let queued = 0;
          const reasons: Record<string, number> = {};
          for (const familyId of families) {
            const signal = await evaluateBiometricStress(familyId);
            reasons[signal.reason] = (reasons[signal.reason] ?? 0) + 1;
            if (!signal.elevated) continue;

            // Cooldown — don't double-prompt within an hour.
            const { data: recent } = await client
              .from("kid_ui_nudges")
              .select("id")
              .eq("family_id", familyId)
              .contains("payload", { kind: "sensory_regulation" })
              .gte("scheduled_for", cooldown)
              .limit(1);
            if (recent && recent.length > 0) continue;

            const { error } = await client.from("kid_ui_nudges").insert({
              family_id: familyId,
              scheduled_for: new Date().toISOString(),
              payload: {
                kind: "sensory_regulation",
                message:
                  "Let's pause for a moment. Three slow breaths together — you've got this.",
                suggested_action: "breathing_3x",
                trigger_reason: signal.reason,
                trigger_detail: signal.detail,
              },
            });
            if (error) continue;

            await client.from("family_events").insert({
              family_id: familyId,
              event_type: "sensory_protection_triggered",
              source: "agent",
              severity: "notable",
              payload: {
                trigger_reason: signal.reason,
                ...signal.detail,
              },
            });
            queued++;
          }

          return { scanned: families.size, queued, reasons };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
