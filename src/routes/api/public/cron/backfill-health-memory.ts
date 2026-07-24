/**
 * Audit remediation — one-off historic health-observation backfill.
 *
 * Pulls every non-deleted row from `health_observations` (regardless of age)
 * and pushes it through `buildHealthObservationText` + `upsertMemoryChunk`
 * so Bear-Brother's semantic recall includes everything that pre-dates the
 * Pillar-2 severity bump.
 *
 * Safe to re-run: `upsertMemoryChunk` is idempotent via SHA-256 content hash
 * (returns `inserted=false, reason='duplicate'` on re-runs).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { buildHealthObservationText, upsertMemoryChunk } from "@/server/memory.server";

const PAGE = 200;

export const Route = createFileRoute("/api/public/cron/backfill-health-memory")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("memory_consolidation", async () => {
          const client = supabaseAdmin as any;

          let scanned = 0;
          let inserted = 0;
          let skipped = 0;
          let failed = 0;
          let from = 0;

          // Paginate to avoid Supabase's default 1000-row limit and to keep
          // each embed-batch responsive.
          // eslint-disable-next-line no-constant-condition
          while (true) {
            const { data, error } = await client
              .from("health_observations")
              .select(
                "id, family_id, observed_at, value_numeric, value_text, unit, metric_type_id, health_metric_types(key)",
              )
              .eq("is_deleted", false)
              .order("observed_at", { ascending: false })
              .range(from, from + PAGE - 1);
            if (error) throw new Error(`fetch failed: ${error.message}`);
            const rows = (data ?? []) as any[];
            if (rows.length === 0) break;

            for (const row of rows) {
              scanned++;
              const out = await upsertMemoryChunk({
                familyId: row.family_id,
                sourceType: "health_observation",
                sourceId: row.id ?? null,
                sourceDate: row.observed_at ? String(row.observed_at).slice(0, 10) : null,
                content: buildHealthObservationText(row),
                metadata: {
                  metric_key: row.health_metric_types?.key ?? null,
                  value_numeric: row.value_numeric,
                  value_text: row.value_text,
                  unit: row.unit,
                  backfilled: true,
                },
              });
              if (out.inserted) inserted++;
              else if (out.ok) skipped++;
              else failed++;
            }

            if (rows.length < PAGE) break;
            from += PAGE;
          }

          return { scanned, inserted, skipped, failed };
        });

        if (!wrapped.ok) {
          return Response.json(
            { ok: false, error: wrapped.error?.slice(0, 1000) },
            { status: 500 },
          );
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
