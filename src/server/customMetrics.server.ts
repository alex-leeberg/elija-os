/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Custom-metric server helpers.
 *
 * Two surfaces:
 *   - `listFilterableMetrics` — every health_metric_type visible to the family
 *     (globals + family-scoped, minus medications, minus soft-deleted) used to
 *     populate the dynamic `TimelineTagBar`.
 *   - `createCustomMetric` — write a brand new tracker into
 *     `health_metric_types` scoped to the current family. Slug is derived from
 *     the label with a short random suffix to avoid collisions on the
 *     per-family unique(key) index.
 *
 * RLS allows family managers to insert any category except 'medication' is
 * already handled by `medicationTypes.server.ts`. We deliberately reject
 * 'medication' here so the PO has one obvious creation path per kind.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type FilterableMetric = {
  id: string;
  key: string;
  label: string;
  category: string | null;
  unit: string | null;
  /** True when the row's `family_id` equals the caller's family. */
  isCustom: boolean;
};

export async function listFilterableMetrics(
  accessToken: string,
): Promise<{ ok: true; metrics: FilterableMetric[] }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data, error } = await client
    .from("health_metric_types")
    .select("id, key, label, unit, category, family_id")
    .eq("is_deleted", false)
    .or(`family_id.is.null,family_id.eq.${admin.familyId}`)
    .neq("category", "medication")
    .order("label", { ascending: true });

  if (error) {
    console.error("[customMetrics] list failed", error);
    return { ok: true, metrics: [] };
  }

  const metrics: FilterableMetric[] = ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    key: r.key as string,
    label: r.label as string,
    category: (r.category ?? null) as string | null,
    unit: (r.unit ?? null) as string | null,
    isCustom: r.family_id === admin.familyId,
  }));

  return { ok: true, metrics };
}

export type CustomMetricCategory = "vital" | "bodily" | "growth" | "custom";

export type CreateCustomMetricInput = {
  label: string;
  category: CustomMetricCategory;
  unit: string | null;
  iconName: string | null;
};

const KEY_SAFE_RE = /[^a-z0-9_]+/g;

/** Pure helper exported for unit testing. */
export function deriveCustomMetricKey(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(KEY_SAFE_RE, "")
    .slice(0, 32);
  const base = slug.length > 0 ? slug : "metric";
  const suffix = Math.random().toString(36).slice(2, 8);
  return `cm_${base}_${suffix}`;
}

export async function createCustomMetric(
  accessToken: string,
  input: CreateCustomMetricInput,
): Promise<
  | { ok: true; metric: FilterableMetric }
  | { ok: false; error: string }
> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const label = input.label.trim();
  if (label.length === 0 || label.length > 60) {
    return { ok: false, error: "invalid-label" };
  }
  if (input.category === ("medication" as unknown as CustomMetricCategory)) {
    return { ok: false, error: "use-medication-flow" };
  }

  const client = supabaseAdmin as any;
  const metadata: Record<string, unknown> = { custom: true };
  if (input.iconName) metadata.iconName = input.iconName;

  // Try once, retry exactly once on unique-violation (23505) with a fresh key
  // so a one-in-billions slug collision doesn't bubble up as a raw PG error.
  let lastError: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const key = deriveCustomMetricKey(label);
    const { data, error } = await client
      .from("health_metric_types")
      .insert({
        key,
        label,
        unit: input.unit ?? null,
        category: input.category,
        family_id: admin.familyId,
        metadata,
      })
      .select("id, key, label, unit, category, family_id")
      .single();

    if (!error && data) {
      return {
        ok: true,
        metric: {
          id: data.id as string,
          key: data.key as string,
          label: data.label as string,
          category: (data.category ?? null) as string | null,
          unit: (data.unit ?? null) as string | null,
          isCustom: data.family_id === admin.familyId,
        },
      };
    }
    lastError = error;
    if (error?.code !== "23505") break;
    console.warn("[customMetrics] key collision, retrying", { key });
  }

  console.error("[customMetrics] create failed", lastError);
  return { ok: false, error: lastError?.message ?? "insert-failed" };
}
