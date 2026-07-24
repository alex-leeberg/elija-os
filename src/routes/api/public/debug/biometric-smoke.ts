/**
 * Phase 9 — Synthetic biometric smoke test.
 *
 * Injects N synthetic `health_observations` rows for the requested family
 * (heart_rate or hrv) so the PO can verify that `evaluateBiometricStress`
 * flips to `elevated: true` and that the downstream `sensory-protection` /
 * `special-interest-infusion` crons react with the expected `family_events`.
 *
 * Auth: `x-cron-secret` header must equal `process.env.CRON_SECRET`.
 *
 * Body:
 *   {
 *     "familyId": "<uuid>",
 *     "scenario": "hr_spike" | "hrv_drop" | "clear",
 *     "samples": 6   // optional, default 6
 *   }
 *
 * Returns the evaluator's verdict + the most recent matching family_events
 * so the PO can see the full loop in one call.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { evaluateBiometricStress } from "@/server/biometricStress.server";

type Scenario = "hr_spike" | "hrv_drop" | "clear";

async function metricId(key: string): Promise<string | null> {
  const { data } = await (supabaseAdmin as any)
    .from("health_metric_types")
    .select("id")
    .eq("key", key)
    .maybeSingle();
  return data?.id ?? null;
}

async function injectSamples(
  familyId: string,
  metricKey: string,
  values: number[],
): Promise<{ inserted: number; error?: string }> {
  const id = await metricId(metricKey);
  if (!id) return { inserted: 0, error: `metric_type_not_found:${metricKey}` };
  const now = Date.now();
  const rows = values.map((v, i) => ({
    family_id: familyId,
    metric_type_id: id,
    value_numeric: v,
    observed_at: new Date(now - (values.length - i) * 60_000).toISOString(),
    source: "smoke_test",
  }));
  const { error } = await (supabaseAdmin as any)
    .from("health_observations")
    .insert(rows);
  if (error) return { inserted: 0, error: error.message };
  return { inserted: rows.length };
}

export const Route = createFileRoute("/api/public/debug/biometric-smoke")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret) {
          return Response.json({ ok: false, error: "CRON_SECRET not configured" }, { status: 503 });
        }
        if (request.headers.get("x-cron-secret") !== secret) {
          return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
        }

        let body: { familyId?: string; scenario?: Scenario; samples?: number } = {};
        try { body = await request.json(); } catch { /* */ }
        const familyId = body.familyId?.trim();
        const scenario: Scenario = body.scenario ?? "hr_spike";
        const samples = Math.max(3, Math.min(20, body.samples ?? 6));
        if (!familyId) {
          return Response.json({ ok: false, error: "familyId required" }, { status: 400 });
        }

        const inject: Record<string, unknown> = {};
        if (scenario === "hr_spike") {
          // Recent values well above adult resting baseline → +20 BPM threshold.
          const vals = Array.from({ length: samples }, () => 135 + Math.round(Math.random() * 10));
          inject.heart_rate = await injectSamples(familyId, "heart_rate", vals);
        } else if (scenario === "hrv_drop") {
          // Need a baseline first (older window) + recent drop. Insert both.
          const client = supabaseAdmin as any;
          const hrvId = await metricId("hrv");
          if (hrvId) {
            const base = Date.now();
            const baselineRows = Array.from({ length: 12 }, (_, i) => ({
              family_id: familyId,
              metric_type_id: hrvId,
              value_numeric: 60 + Math.round(Math.random() * 5),
              observed_at: new Date(base - (i + 1) * 6 * 60 * 60_000).toISOString(),
              source: "smoke_test",
            }));
            await client.from("health_observations").insert(baselineRows);
          }
          const recent = Array.from({ length: samples }, () => 30 + Math.round(Math.random() * 5));
          inject.hrv = await injectSamples(familyId, "hrv", recent);
        } else {
          inject.note = "no samples injected";
        }

        // Re-evaluate immediately
        const verdict = await evaluateBiometricStress(familyId);

        // Surface the most recent biometric-driven family_events for visibility.
        const { data: events } = await (supabaseAdmin as any)
          .from("family_events")
          .select("event_type, severity, occurred_at, payload")
          .eq("family_id", familyId)
          .in("event_type", [
            "sensory_protection_triggered",
            "interest_bridge_injected",
            "biometric_alarm_health_high_hr",
          ])
          .order("occurred_at", { ascending: false })
          .limit(5);

        return Response.json({
          ok: true,
          familyId,
          scenario,
          inject,
          verdict,
          recentEvents: events ?? [],
          nextSteps: [
            "POST /api/public/cron/sensory-protection (no body) to fire the regulation queue",
            "POST /api/public/cron/special-interest-infusion (no body) to test interest bridges",
            "Re-GET family_events to confirm sensory_protection_triggered / interest_bridge_injected rows appeared",
          ],
        });
      },
    },
  },
});
