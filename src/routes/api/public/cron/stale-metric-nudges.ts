/**
 * Stale-metric nudges — Pillar 3.
 *
 * For every (family, tracked_metric_cadence row) check the latest health
 * observation. If `now - observed_at >= cadence_days`, fire ONE nudge per
 * metric per Berlin-day:
 *   1. Append a row to `future_timeline_items` (kind='reminder',
 *      metadata.kind='metric_nudge_<metric_key>') so it shows in the Brain
 *      Reminders Drawer with native snooze/delete.
 *   2. Post a contextual chat message via `unified_messages` so the parents
 *      see it next time they open Bear-Brother.
 *
 * Idempotency: the `future_timeline_items` row is keyed by
 *   metadata.idempotency_key = "metric_nudge:<metric>:<YYYY-MM-DD>:<family>"
 * so a re-run on the same day is a no-op.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { berlinDateISO, now as berlinNow } from "@/lib/time/berlinNow";
import { type RichGoalResult, withGoalRun } from "@/server/agentWatchdog.server";
import {
  buildNudgeIdempotencyKey,
  buildNudgeTitle,
  buildStaleNudgeBody,
  isMetricStale,
  NUDGE_METADATA_KIND_PREFIX,
} from "@/server/staleMetricNudges.logic";

/** German labels for the small set of metrics we currently nudge on. */
const METRIC_LABEL_DE: Record<string, string> = {
  weight: "Gewicht",
  height: "Körpergröße",
  head_circumference: "Kopfumfang",
};

type Cadence = { metric_key: string; cadence_days: number };
type MetricType = { id: string; key: string; label: string; unit: string | null };

async function loadEnabledCadences(): Promise<Cadence[]> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("tracked_metric_cadence")
    .select("metric_key, cadence_days")
    .eq("enabled", true);
  return (data ?? []) as Cadence[];
}

async function loadMetricTypes(keys: string[]): Promise<Map<string, MetricType>> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("health_metric_types")
    .select("id, key, label, unit")
    .in("key", keys)
    .eq("is_deleted", false);
  const map = new Map<string, MetricType>();
  for (const row of (data ?? []) as MetricType[]) map.set(row.key, row);
  return map;
}

async function loadLatestObservation(
  familyId: string,
  metricTypeId: string,
): Promise<{ observed_at: string; value_numeric: number | null; unit: string | null } | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("health_observations")
    .select("observed_at, value_numeric, unit")
    .eq("family_id", familyId)
    .eq("metric_type_id", metricTypeId)
    .eq("is_deleted", false)
    .order("observed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

async function nudgeAlreadyFired(familyId: string, idempotencyKey: string): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("future_timeline_items")
    .select("id")
    .eq("family_id", familyId)
    .contains("metadata", { idempotency_key: idempotencyKey })
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

export const Route = createFileRoute("/api/public/cron/stale-metric-nudges")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("stale_metric_nudges", async (): Promise<RichGoalResult<unknown>> => {
          const client = supabaseAdmin as any;
          const today = berlinDateISO();
          const nowDate = berlinNow();
          const warnings: string[] = [];

          const cadences = await loadEnabledCadences();
          if (cadences.length === 0) {
            return { outcome: "success_noop", summary: `${today} · no cadences configured`, warnings: [], result: {} };
          }

          const metricTypes = await loadMetricTypes(cadences.map((c) => c.metric_key));

          const { data: families } = await client
            .from("family_settings")
            .select("family_id, daily_reminders_enabled")
            .eq("is_deleted", false);

          let familiesEligible = 0;
          let nudgesCreated = 0;
          let chatsPosted = 0;
          let alreadyFired = 0;
          let fresh = 0;

          for (const f of (families ?? []) as Array<{ family_id: string; daily_reminders_enabled: boolean | null }>) {
            if (f.daily_reminders_enabled === false) continue;
            familiesEligible++;

            for (const cad of cadences) {
              const mt = metricTypes.get(cad.metric_key);
              if (!mt) {
                warnings.push(`unknown metric_key in cadence: ${cad.metric_key}`);
                continue;
              }

              const idempotencyKey = buildNudgeIdempotencyKey({
                familyId: f.family_id,
                metricKey: cad.metric_key,
                dateIso: today,
              });
              if (await nudgeAlreadyFired(f.family_id, idempotencyKey)) {
                alreadyFired++;
                continue;
              }

              const last = await loadLatestObservation(f.family_id, mt.id);
              const { stale, daysSince } = isMetricStale({
                lastObservedAt: last?.observed_at ?? null,
                now: nowDate,
                cadenceDays: cad.cadence_days,
              });
              if (!stale) {
                fresh++;
                continue;
              }

              const labelDe = METRIC_LABEL_DE[cad.metric_key] ?? mt.label;
              const unit = last?.unit ?? mt.unit ?? null;
              const body = buildStaleNudgeBody({
                metricLabelDe: labelDe,
                lastDateIso: last?.observed_at ?? null,
                lastValue: last?.value_numeric ?? null,
                unit,
                daysSince,
              });

              // 1) Future timeline reminder (Brain drawer entry).
              const { error: itemErr } = await client.from("future_timeline_items").insert({
                family_id: f.family_id,
                title: buildNudgeTitle(labelDe),
                notes: body,
                kind: "reminder",
                priority: "normal",
                due_date: today,
                tags: ["metric_nudge", cad.metric_key],
                source: "agent",
                channel: "web",
                metadata: {
                  kind: `${NUDGE_METADATA_KIND_PREFIX}${cad.metric_key}`,
                  metric_key: cad.metric_key,
                  cadence_days: cad.cadence_days,
                  days_since: Number.isFinite(daysSince) ? daysSince : null,
                  last_observed_at: last?.observed_at ?? null,
                  last_value: last?.value_numeric ?? null,
                  unit,
                  idempotency_key: idempotencyKey,
                },
              });
              if (itemErr) {
                warnings.push(
                  `family ${f.family_id.slice(0, 8)} ${cad.metric_key}: future_item insert failed (${itemErr.message ?? "unknown"})`,
                );
                continue;
              }
              nudgesCreated++;

              // 2) Contextual chat injection.
              const { error: chatErr } = await client.from("unified_messages").insert({
                family_id: f.family_id,
                user_id: null,
                sender_type: "ai",
                source: "web",
                body,
                metadata: {
                  channel: "web",
                  kind: `${NUDGE_METADATA_KIND_PREFIX}${cad.metric_key}`,
                  metric_key: cad.metric_key,
                  idempotency_key: idempotencyKey,
                  target_date: today,
                },
              });
              if (chatErr) {
                warnings.push(
                  `family ${f.family_id.slice(0, 8)} ${cad.metric_key}: chat post failed (${chatErr.message ?? "unknown"})`,
                );
              } else {
                chatsPosted++;
                await client
                  .from("family_settings")
                  .update({ bear_unread_at: new Date().toISOString() })
                  .eq("family_id", f.family_id);
              }
            }
          }

          const didWork = nudgesCreated > 0 || chatsPosted > 0;
          const summary = didWork
            ? `${today} · nudges=${nudgesCreated} chats=${chatsPosted} families=${familiesEligible} fresh=${fresh} alreadyFired=${alreadyFired}`
            : `${today} · idle (families=${familiesEligible}, fresh=${fresh}, alreadyFired=${alreadyFired})`;

          return {
            outcome: didWork ? "success" : "success_noop",
            summary,
            warnings,
            result: { today, nudgesCreated, chatsPosted, familiesEligible, fresh, alreadyFired },
          };
        });

        if (!wrapped.ok) {
          return Response.json(
            { ok: false, error: wrapped.error?.slice(0, 500), outcome: wrapped.outcome, summary: wrapped.summary },
            { status: 500 },
          );
        }
        return Response.json({
          ok: true,
          outcome: wrapped.outcome,
          summary: wrapped.summary,
          warnings: wrapped.warnings,
          ...(wrapped.result as object),
        });
      },
    },
  },
});
