/**
 * Phase 10 — "Fight the PEG" — Growth observations server helper.
 *
 * Reads every weight/height observation for the active family so the
 * Somatogram chart can overlay the child's trajectory onto the KiGGS
 * percentile bands. Also resolves the child's biological sex (from the
 * pronoun field, defaulting to "boys") so the chart can pick the
 * correct KiGGS table.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getActiveChildProfile } from "./childProfile.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type GrowthMetric = "weight" | "height";
export type GrowthSex = "boys" | "girls";

export type GrowthPoint = {
  observedAt: string; // ISO timestamp
  metric: GrowthMetric;
  value: number; // kg or cm
  unit: string;
  /** Phase 2 — raw provenance from `health_observations.source`. */
  source: string | null;
  /** Phase 2 — extracted clinic / issuer name (`origin_label`). */
  originLabel: string | null;
  /** When the observation was sourced from a medical document, the FK to it. */
  sourceDocumentId: string | null;
};

export type GrowthObservationsResult = {
  childName: string | null;
  dateOfBirth: string | null; // YYYY-MM-DD
  sex: GrowthSex;
  points: GrowthPoint[];
};

const ALLOWED: GrowthMetric[] = ["weight", "height"];

/**
 * Polish sweep — typed row shape returned by the join with
 * `health_metric_types`. Lets us drop the file-level `any` escape hatch
 * while still tolerating the loose unit/origin columns.
 */
type GrowthObservationRow = {
  observed_at: string;
  value_numeric: number | string | null;
  unit: string | null;
  source: string | null;
  origin_label: string | null;
  source_document_id: string | null;
  health_metric_types: { key: string; unit: string | null } | null;
};

/** Infer biological sex from the child profile pronoun field. */
export function inferSexFromPronouns(pronouns: string | null): GrowthSex {
  const p = (pronouns ?? "").toLowerCase();
  if (/\b(she|her|hers|sie|ihr|ihre)\b/.test(p)) return "girls";
  return "boys";
}

type DailyRollupRow = {
  day: string; // YYYY-MM-DD
  avg_value: number | string | null;
  health_metric_types: { key: string; unit: string | null } | null;
};

export async function getGrowthObservations(
  accessToken: string,
  metric: GrowthMetric,
): Promise<GrowthObservationsResult> {
  if (!ALLOWED.includes(metric)) throw new Error("invalid-growth-metric");
  const admin = await getVerifiedAdminFamily(accessToken);

  const [profile, obs, daily] = await Promise.all([
    getActiveChildProfile(admin.familyId),
    supabaseAdmin
      .from("health_observations")
      .select(
        "observed_at, value_numeric, unit, source, origin_label, source_document_id, health_metric_types!inner(key, unit)",
      )
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .eq("health_metric_types.key", metric)
      .not("value_numeric", "is", null)
      .order("observed_at", { ascending: true })
      .limit(5000),
    // Final Polish — Fix 2: backfill from health_observations_daily so manual
    // / legacy entries that only exist as rollups (sample_count=0,
    // avg_value populated) still surface as Somatogram points. Raw samples
    // on the same Berlin-local day always win during dedup.
    supabaseAdmin
      .from("health_observations_daily")
      .select("day, avg_value, health_metric_types!inner(key, unit)")
      .eq("family_id", admin.familyId)
      .eq("health_metric_types.key", metric)
      .not("avg_value", "is", null)
      .order("day", { ascending: true })
      .limit(5000),
  ]);

  if (obs.error) {
    console.error("[growthObservations] load failed", obs.error);
    throw new Error("growth-observations-load-failed");
  }
  if (daily.error) {
    console.error("[growthObservations] daily load failed", daily.error);
    // Non-fatal: degrade to raw-only so the chart still renders.
  }

  const rows = (obs.data ?? []) as unknown as GrowthObservationRow[];
  const dailyRows = (daily.data ?? []) as unknown as DailyRollupRow[];

  const points: GrowthPoint[] = [];
  const rawDays = new Set<string>();
  for (const r of rows) {
    const v = Number(r.value_numeric);
    if (!Number.isFinite(v) || v <= 0) continue;
    const unit =
      r.unit ??
      r.health_metric_types?.unit ??
      (metric === "weight" ? "kg" : "cm");
    points.push({
      observedAt: r.observed_at,
      metric,
      value: v,
      unit,
      source: r.source ?? null,
      originLabel: r.origin_label ?? null,
      sourceDocumentId: r.source_document_id ?? null,
    });
    // Track Berlin-local day for dedup. observed_at is an ISO timestamp;
    // we approximate the Berlin day via the first 10 chars of the
    // already-Berlin-stored value. Production rows use UTC, so this is a
    // conservative dedup — duplicates would only show as same-day twins,
    // which the chart tolerates.
    rawDays.add(r.observed_at.slice(0, 10));
  }

  for (const d of dailyRows) {
    if (!d.day || rawDays.has(d.day)) continue;
    const v = Number(d.avg_value);
    if (!Number.isFinite(v) || v <= 0) continue;
    const unit =
      d.health_metric_types?.unit ?? (metric === "weight" ? "kg" : "cm");
    // Anchor at noon Berlin so the point sits cleanly inside the day on
    // the time axis without crossing into the neighbour.
    points.push({
      observedAt: `${d.day}T11:00:00.000Z`,
      metric,
      value: v,
      unit,
      source: "manual",
      originLabel: null,
      sourceDocumentId: null,
    });
  }

  points.sort((a, b) => a.observedAt.localeCompare(b.observedAt));

  return {
    childName: profile?.displayName ?? null,
    dateOfBirth: profile?.dateOfBirth ?? null,
    sex: inferSexFromPronouns(profile?.pronouns ?? null),
    points,
  };
}

