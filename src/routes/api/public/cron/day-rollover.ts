/**
 * Day-rollover cleanup cron.
 *
 * Runs hourly. For every family with proactive_prep_enabled, sweeps any
 * uncompleted, unlocked planned_day_items on dates strictly before
 * "Elija yesterday" (where the day rolls over at 03:00 local) and
 * soft-deletes them so they don't clutter history or get wrongly carried
 * forward by the planner.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { assertCronCaller } from "@/server/cronAuth.server";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getElijaYesterdayIso } from "@/lib/planner/today";
import { rolloverStalePlannedItems } from "@/server/plannerSync.server";
import { getEnergyLedgerStateAsService } from "@/server/energyLedger.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { ensureFounderMonthlyPot } from "@/server/founderWallet.server";
import { completeDaySnapshot } from "@elija-os/core/dayFeed/daySnapshot";
import {
  DEMO_MASTER_FAMILY_ID,
  DEMO_SANDBOX_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";

export const Route = createFileRoute("/api/public/cron/day-rollover")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await assertCronCaller(request);
        if (denied) return denied;
        const client = supabaseAdmin as any;

        const wrapped = await withGoalRun("day_rollover", async () => {
          const { data: settings, error: settingsError } = await client
            .from("family_settings")
            .select("family_id")
            .eq("is_deleted", false)
            // The demo tenants are curated + rebuilt by the demo reset only.
            // Auto-planning here created empty days that hid the curated day.
            .not(
              "family_id",
              "in",
              `(${DEMO_MASTER_FAMILY_ID},${DEMO_SANDBOX_FAMILY_ID})`,
            );
          if (settingsError) throw new Error(`settings-query-failed: ${settingsError.message}`);

          const cutoff = getElijaYesterdayIso();
          let totalSwept = 0;
          let totalSnapshotted = 0;
          const errors: string[] = [];
          for (const s of (settings ?? []) as Array<{ family_id: string }>) {
            try {
              const { swept } = await rolloverStalePlannedItems(s.family_id, cutoff);
              totalSwept += swept;
              const { data: existingSnapshot, error: existingSnapshotError } = await client
                .from("day_index")
                .select("energy_snapshot, dominant_symbol_set_id")
                .eq("family_id", s.family_id)
                .eq("day_date", cutoff)
                .maybeSingle();
              if (existingSnapshotError) {
                throw new Error(`day-snapshot-query-failed: ${existingSnapshotError.message}`);
              }
              // A closed day is immutable. Hourly retries may fill a missing
              // snapshot, but must never recalculate one already captured.
              if (
                existingSnapshot?.energy_snapshot &&
                existingSnapshot?.dominant_symbol_set_id
              ) continue;
              const [{ data: family, error: familyError }, energy] = await Promise.all([
                client
                  .from("families")
                  .select("active_symbol_set_id")
                  .eq("id", s.family_id)
                  .maybeSingle(),
                getEnergyLedgerStateAsService(s.family_id, cutoff),
              ]);
              if (familyError) throw new Error(`family-query-failed: ${familyError.message}`);
              const completed = completeDaySnapshot(
                {
                  energySnapshot: existingSnapshot?.energy_snapshot ?? null,
                  dominantSymbolSetId: existingSnapshot?.dominant_symbol_set_id ?? null,
                },
                {
                  dominantSymbolSetId: family?.active_symbol_set_id ?? null,
                  energySnapshot: {
                    startCharge: energy.startCharge,
                    endCharge: energy.endCharge,
                    tippingPointId: energy.tippingPointId,
                    source: energy.source,
                  },
                },
              );
              const { error: snapshotError } = await client.from("day_index").upsert(
                {
                  family_id: s.family_id,
                  day_date: cutoff,
                  dominant_symbol_set_id: completed.dominantSymbolSetId,
                  energy_snapshot: completed.energySnapshot,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: "family_id,day_date" },
              );
              if (snapshotError) throw new Error(`day-snapshot-failed: ${snapshotError.message}`);
              totalSnapshotted += 1;
            } catch (err) {
              errors.push(`${s.family_id}: ${err instanceof Error ? err.message : String(err)}`);
            }
          }
          if (errors.length > 0 && totalSwept === 0) {
            throw new Error(errors.join(" | ").slice(0, 500));
          }
          // Founder fair-use pot: once per Berlin month (idempotent key).
          await ensureFounderMonthlyPot().catch((e) => errors.push(`founder_pot:${e instanceof Error ? e.message : String(e)}`));
          return { swept: totalSwept, snapshotted: totalSnapshotted, cutoff, errors };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 1000) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
