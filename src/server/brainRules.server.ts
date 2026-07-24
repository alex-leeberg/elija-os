/**
 * Phase 9.7 — Brain rules (transparent thresholds).
 * Stored in `family_settings.brain_rules` (jsonb). Defaults match the original
 * hardcoded values, so an empty object behaves exactly like the old system.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type BrainRules = {
  heartbeatMinutes: number;
  hrHighBpm: number;
  hrLowBpm: number;
  spo2LowPct: number;
  moodLowThreshold: number;
  eventThrottleMinutes: number;
  /** Morning readiness score below which today is clamped to `low` cap. */
  readinessLowThreshold: number;
  /** Mean SpO2 during the sleep window below which the night is flagged. */
  spo2NightLowPct: number;
};

export const BRAIN_RULES_DEFAULTS: BrainRules = {
  heartbeatMinutes: 60,
  hrHighBpm: 140,
  hrLowBpm: 50,
  spo2LowPct: 92,
  moodLowThreshold: 2,
  eventThrottleMinutes: 2,
  readinessLowThreshold: 40,
  spo2NightLowPct: 93,
};

export const BRAIN_RULES_BOUNDS: Record<keyof BrainRules, { min: number; max: number; step: number }> = {
  heartbeatMinutes: { min: 5, max: 240, step: 5 },
  hrHighBpm: { min: 100, max: 220, step: 1 },
  hrLowBpm: { min: 30, max: 80, step: 1 },
  spo2LowPct: { min: 80, max: 99, step: 1 },
  moodLowThreshold: { min: 1, max: 5, step: 1 },
  eventThrottleMinutes: { min: 1, max: 60, step: 1 },
  readinessLowThreshold: { min: 20, max: 70, step: 5 },
  spo2NightLowPct: { min: 85, max: 97, step: 1 },
};

function coerce(input: any): BrainRules {
  const out = { ...BRAIN_RULES_DEFAULTS };
  if (input && typeof input === "object") {
    for (const key of Object.keys(BRAIN_RULES_DEFAULTS) as Array<keyof BrainRules>) {
      const raw = (input as any)[key];
      const n = Number(raw);
      if (Number.isFinite(n)) {
        const b = BRAIN_RULES_BOUNDS[key];
        out[key] = Math.max(b.min, Math.min(b.max, n));
      }
    }
  }
  return out;
}

export async function resolveBrainRules(familyId: string): Promise<BrainRules> {
  const { data } = await (supabaseAdmin as any)
    .from("family_settings")
    .select("brain_rules, heartbeat_interval_minutes")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  const rules = coerce(data?.brain_rules);
  // Back-compat: if brain_rules.heartbeatMinutes is unset, fall back to the
  // legacy column on family_settings.
  const stored = (data?.brain_rules ?? {}) as Record<string, unknown>;
  if (stored.heartbeatMinutes == null && Number.isFinite(Number(data?.heartbeat_interval_minutes))) {
    const v = Number(data.heartbeat_interval_minutes);
    if (v >= BRAIN_RULES_BOUNDS.heartbeatMinutes.min) rules.heartbeatMinutes = v;
  }
  return rules;
}

export async function saveBrainRules(familyId: string, patch: Partial<BrainRules>): Promise<BrainRules> {
  const current = await resolveBrainRules(familyId);
  const next = coerce({ ...current, ...patch });
  const client = supabaseAdmin as any;
  await client
    .from("family_settings")
    .upsert(
      {
        family_id: familyId,
        brain_rules: next,
        heartbeat_interval_minutes: next.heartbeatMinutes,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
  return next;
}
