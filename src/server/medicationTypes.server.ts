/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Phase 4 — Per-family medication types.
 *
 * Medications are stored as rows in `health_metric_types` with
 * `category = 'medication'` and `family_id = <current family>`. Observations
 * live in `health_observations` like every other vital, so the existing RAG
 * / day_index / agent pipeline picks them up automatically.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type MedicationType = {
  id: string;
  key: string;
  label: string;
  unit: string | null;
  iconName: string | null;
  defaultDoseText: string | null;
};

export async function listFamilyMedicationTypes(
  accessToken: string,
): Promise<{ ok: true; medications: MedicationType[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data, error } = await client
    .from("health_metric_types")
    .select("id, key, label, unit, metadata")
    .eq("category", "medication")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("label", { ascending: true });

  if (error) {
    console.error("[medicationTypes] list failed", error);
    return { ok: true, medications: [] };
  }

  const medications: MedicationType[] = ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    key: r.key as string,
    label: r.label as string,
    unit: (r.unit ?? null) as string | null,
    iconName: (r.metadata?.iconName ?? null) as string | null,
    defaultDoseText: (r.metadata?.defaultDoseText ?? null) as string | null,
  }));

  return { ok: true, medications };
}

export type CreateMedicationTypeInput = {
  label: string;
  unit: string | null;
  iconName: string | null;
  defaultDoseText: string | null;
};

const KEY_SAFE_RE = /[^a-z0-9_]+/g;

function deriveMedicationKey(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(KEY_SAFE_RE, "")
    .slice(0, 32);
  const base = slug.length > 0 ? slug : "med";
  // Suffix with short random so concurrent inserts can't collide on the
  // per-family unique(key) index.
  const suffix = Math.random().toString(36).slice(2, 8);
  return `med_${base}_${suffix}`;
}

export async function createFamilyMedicationType(
  accessToken: string,
  input: CreateMedicationTypeInput,
): Promise<{ ok: true; medication: MedicationType } | { ok: false; error: string }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const label = input.label.trim();
  if (label.length === 0 || label.length > 80) {
    return { ok: false, error: "invalid-label" };
  }

  const client = supabaseAdmin as any;
  const key = deriveMedicationKey(label);
  const metadata: Record<string, unknown> = {};
  if (input.iconName) metadata.iconName = input.iconName;
  if (input.defaultDoseText) metadata.defaultDoseText = input.defaultDoseText;

  const { data, error } = await client
    .from("health_metric_types")
    .insert({
      key,
      label,
      unit: input.unit ?? null,
      category: "medication",
      family_id: admin.familyId,
      metadata,
    })
    .select("id, key, label, unit, metadata")
    .single();

  if (error || !data) {
    console.error("[medicationTypes] create failed", error);
    return { ok: false, error: error?.message ?? "insert-failed" };
  }

  return {
    ok: true,
    medication: {
      id: data.id as string,
      key: data.key as string,
      label: data.label as string,
      unit: (data.unit ?? null) as string | null,
      iconName: (data.metadata?.iconName ?? null) as string | null,
      defaultDoseText: (data.metadata?.defaultDoseText ?? null) as string | null,
    },
  };
}
