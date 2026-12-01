/**
 * Feature-flag helper (Wave 4 — safe vibe-coding).
 *
 * Risky or freshly AI-prompted surfaces can be hidden behind a per-family
 * flag stored in `family_settings.feature_flags` (JSONB, default `{}` = off).
 * The PO enables a flag on his own `family_id` first, verifies it in
 * production, and only then rolls it out.
 *
 * Server-only. Never import from client code.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/* eslint-disable @typescript-eslint/no-explicit-any */
const admin = () => supabaseAdmin as any;

/** Feature keys are documented here so flags never become mystery strings. */
export const FEATURE_KEYS = {
  /** Encrypted-PII read/write path for caregiver contact details. */
  piiEncryption: "pii_encryption",
  /** Public demo snapshot publishing UI. */
  demoSnapshot: "demo_snapshot",
} as const;

export type FeatureKey = (typeof FEATURE_KEYS)[keyof typeof FEATURE_KEYS] | (string & {});

/**
 * Pure decision: is `key` truthy in this flag bag?
 * Only a literal `true` counts — a missing key, `false`, `0` or `"true"`
 * string all mean "off", so a malformed row can never open a feature.
 */
export function decideFeature(
  flags: Record<string, unknown> | null | undefined,
  key: string,
): boolean {
  return flags?.[key] === true;
}

/** Read the whole flag bag for a family (empty object when unset). */
export async function getFeatureFlags(familyId: string): Promise<Record<string, unknown>> {
  const { data, error } = await admin()
    .from("family_settings")
    .select("feature_flags")
    .eq("family_id", familyId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return {};
  const flags = data?.feature_flags;
  return flags && typeof flags === "object" ? (flags as Record<string, unknown>) : {};
}

/** `true` only when the flag is explicitly enabled for this family. */
export async function isFeatureEnabled(familyId: string, key: FeatureKey): Promise<boolean> {
  if (!familyId) return false;
  return decideFeature(await getFeatureFlags(familyId), key);
}

/** Enable/disable a flag for one family (super-admin tooling). */
export async function setFeatureFlag(
  familyId: string,
  key: FeatureKey,
  enabled: boolean,
): Promise<Record<string, unknown>> {
  const current = await getFeatureFlags(familyId);
  const next = { ...current, [key]: enabled };
  const { error } = await admin()
    .from("family_settings")
    .update({ feature_flags: next })
    .eq("family_id", familyId);
  if (error) throw new Error(`feature-flag-write-failed: ${error.message}`);
  return next;
}
