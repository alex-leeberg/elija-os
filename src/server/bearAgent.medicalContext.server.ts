/**
 * Phase 3C — Bear-Brain Medical Knowledge Loop (server-only, read-only).
 *
 * Builds a structured medical context payload for the Bear agent. It combines:
 *   - recent `health_observations` (with origin_label + source for citation)
 *   - KiGGS percentile band (biological_sex driven; pronouns NEVER used)
 *   - recent `documents_registry` summaries (metadata->>'summary')
 *   - trend detection (2-band drop → triggers a `medical_trend_alert` ai_proposal)
 *
 * GUARDRAILS: read-only. Never mutates child data. Only side effect is inserting
 * a pending ai_proposal that the parent must explicitly review.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  Z_PERCENTILES,
  ageInMonths,
  getKiggsTable,
  lmsForAge,
  lmsValue,
  type KiggsSex,
  type PercentileKey,
} from "@/lib/medical/kiggs/lms";

export type MedicalObservation = {
  date: string;
  observedAt: string;
  valueNumeric: number | null;
  unit: string | null;
  source: string | null;
  originLabel: string | null;
  /** Computed KiGGS percentile band (e.g. "P25") if metric is height/weight + DOB+sex known. */
  percentile: PercentileKey | null;
};

export type MedicalDocumentMention = {
  documentId: string;
  title: string;
  documentDate: string | null;
  summary: string | null;
};

export type MedicalTrend = {
  direction: "stable" | "rising" | "dropping";
  bandDelta: number; // signed integer; negative = drop across N bands
  firstBand: PercentileKey | null;
  lastBand: PercentileKey | null;
};

export type MedicalContext = {
  metricKey: string;
  observations: MedicalObservation[];
  documents: MedicalDocumentMention[];
  trend: MedicalTrend | null;
};

export type BuildMedicalContextInput = {
  familyId: string;
  metricKey: string;
  lookbackDays?: number;
  observationLimit?: number;
  documentLimit?: number;
};

const KIGGS_METRICS = new Set(["weight", "height"]);

/**
 * Compute which percentile band (P3..P97) a value lands closest to.
 * Returns the nearest band by value distance (clamped). Pure.
 */
export function computePercentileBand(
  table: ReturnType<typeof getKiggsTable>,
  ageMonths: number,
  value: number,
): PercentileKey {
  const { L, M, S } = lmsForAge(table, ageMonths);
  let bestKey: PercentileKey = "P50";
  let bestDelta = Infinity;
  for (const { key, z } of Z_PERCENTILES) {
    const candidate = lmsValue(L, M, S, z);
    const delta = Math.abs(candidate - value);
    if (delta < bestDelta) {
      bestDelta = delta;
      bestKey = key;
    }
  }
  return bestKey;
}

const BAND_ORDER: PercentileKey[] = Z_PERCENTILES.map((p) => p.key);

/**
 * Detect a >=2-band drop between the earliest and latest observation in `observations`.
 * Pure: takes ordered (newest-first) observations and returns a trend or null.
 */
export function detectPercentileTrend(
  observations: MedicalObservation[],
): MedicalTrend | null {
  const banded = observations.filter((o) => o.percentile != null);
  if (banded.length < 2) return null;
  // banded[0] is newest. Compare oldest -> newest.
  const newest = banded[0];
  const oldest = banded[banded.length - 1];
  const newIdx = BAND_ORDER.indexOf(newest.percentile as PercentileKey);
  const oldIdx = BAND_ORDER.indexOf(oldest.percentile as PercentileKey);
  if (newIdx < 0 || oldIdx < 0) return null;
  const delta = newIdx - oldIdx;
  let direction: MedicalTrend["direction"] = "stable";
  if (delta <= -2) direction = "dropping";
  else if (delta >= 2) direction = "rising";
  return {
    direction,
    bandDelta: delta,
    firstBand: oldest.percentile,
    lastBand: newest.percentile,
  };
}

/**
 * Normalize raw createServerFn-style args for the medical-context tool.
 * Pure: never touches the network.
 */
export function normalizeMedicalContextArgs(args: any): {
  metricKey: string;
  lookbackDays: number;
} {
  const metricKey =
    typeof args?.metricKey === "string" ? args.metricKey.trim().toLowerCase() : "";
  const raw = Number(args?.lookbackDays ?? 365);
  const lookbackDays = Number.isFinite(raw)
    ? Math.max(7, Math.min(3650, Math.round(raw)))
    : 365;
  return { metricKey, lookbackDays };
}

/**
 * Format a structured medical context for the LLM. Includes explicit citations
 * for every datapoint so the model can quote origin_label + date verbatim
 * (the guardrail against hallucinated values).
 */
export function formatMedicalContextForPrompt(ctx: MedicalContext): string {
  const lines: string[] = [];
  lines.push(`<MEDICAL_CONTEXT metric="${ctx.metricKey}">`);
  if (ctx.observations.length === 0) {
    lines.push("(no observations on file)");
  } else {
    for (const o of ctx.observations) {
      const v = o.valueNumeric ?? "—";
      const u = o.unit ? ` ${o.unit}` : "";
      const pct = o.percentile ? ` [${o.percentile}]` : "";
      const cite = `${o.originLabel ?? o.source ?? "unknown"}`;
      lines.push(`- ${o.date}: ${v}${u}${pct} · src: ${cite}`);
    }
  }
  if (ctx.trend) {
    lines.push(
      `TREND: ${ctx.trend.direction} (Δ=${ctx.trend.bandDelta} bands, ${ctx.trend.firstBand} → ${ctx.trend.lastBand})`,
    );
  }
  if (ctx.documents.length > 0) {
    lines.push("DOCUMENTS:");
    for (const d of ctx.documents) {
      lines.push(`- ${d.documentDate ?? "—"} · ${d.title}: ${d.summary ?? "(no summary)"}`);
    }
  }
  lines.push("</MEDICAL_CONTEXT>");
  return lines.join("\n");
}

/**
 * Look up the active child profile's biological_sex + DOB. Clinical-only.
 * Returns null if not set — we then skip percentile computation entirely.
 */
async function loadClinicalAnchors(
  familyId: string,
): Promise<{ sex: KiggsSex | null; dob: string | null }> {
  const { data } = await (supabaseAdmin as any)
    .from("child_profiles")
    .select("biological_sex, date_of_birth")
    .eq("family_id", familyId)
    .eq("is_active", true)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const sex = data?.biological_sex === "male" || data?.biological_sex === "female"
    ? (data.biological_sex as KiggsSex)
    : null;
  return { sex, dob: (data?.date_of_birth as string | null) ?? null };
}

/** Server-only — fetches observations + documents + computes percentiles. */
export async function buildMedicalContext(
  input: BuildMedicalContextInput,
): Promise<MedicalContext> {
  const { familyId, metricKey } = input;
  const lookbackDays = input.lookbackDays ?? 365;
  const obsLimit = input.observationLimit ?? 20;
  const docLimit = input.documentLimit ?? 5;
  const since = new Date(Date.now() - lookbackDays * 86400_000).toISOString();
  const client = supabaseAdmin as any;

  // 1. Resolve metric type id.
  const { data: type } = await client
    .from("health_metric_types")
    .select("id, unit, key")
    .eq("key", metricKey)
    .maybeSingle();

  let observations: MedicalObservation[] = [];
  if (type) {
    const { data } = await client
      .from("health_observations")
      .select("observed_at, value_numeric, unit, source, origin_label")
      .eq("family_id", familyId)
      .eq("metric_type_id", type.id)
      .eq("is_deleted", false)
      .gte("observed_at", since)
      .order("observed_at", { ascending: false })
      .limit(obsLimit);
    observations = ((data ?? []) as any[]).map((r) => ({
      date: String(r.observed_at).slice(0, 10),
      observedAt: r.observed_at as string,
      valueNumeric:
        r.value_numeric == null ? null : Number(r.value_numeric),
      unit: (r.unit ?? type.unit ?? null) as string | null,
      source: (r.source ?? null) as string | null,
      originLabel: (r.origin_label ?? null) as string | null,
      percentile: null,
    }));
  }

  // 2. Compute percentile bands when metric supports KiGGS.
  if (KIGGS_METRICS.has(metricKey) && observations.length > 0) {
    const { sex, dob } = await loadClinicalAnchors(familyId);
    if (sex && dob) {
      const table = getKiggsTable(sex, metricKey as "weight" | "height");
      const dobDate = new Date(`${dob}T00:00:00Z`);
      observations = observations.map((o) => {
        if (o.valueNumeric == null) return o;
        const ageM = ageInMonths(dobDate, new Date(o.observedAt));
        return { ...o, percentile: computePercentileBand(table, ageM, o.valueNumeric) };
      });
    }
  }

  // 3. Document recall (last N matching).
  const { data: docs } = await client
    .from("documents_registry")
    .select("id, title, document_date, metadata")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("document_date", { ascending: false, nullsFirst: false })
    .limit(docLimit);
  const documents: MedicalDocumentMention[] = ((docs ?? []) as any[]).map((d) => ({
    documentId: d.id as string,
    title: (d.title as string) ?? "(untitled)",
    documentDate: (d.document_date as string | null) ?? null,
    summary: (d?.metadata?.summary as string | null) ?? null,
  }));

  const trend = detectPercentileTrend(observations);

  return { metricKey, observations, documents, trend };
}

/**
 * If trend is a >=2-band drop, file a pending ai_proposal so a parent can review.
 * Returns the inserted proposal id, or null if no action was taken.
 *
 * NOTE: This uses task='medical_trend_alert' (separate from the threshold
 * `brain_rule_proposal` flow) so it never touches BRAIN_RULES_BOUNDS.
 */
export async function maybeFileMedicalTrendProposal(input: {
  familyId: string;
  ctx: MedicalContext;
  createdBy: string | null;
}): Promise<string | null> {
  const { trend, metricKey } = input.ctx;
  if (!trend || trend.direction !== "dropping" || trend.bandDelta > -2) return null;
  const client = supabaseAdmin as any;

  // Idempotency: skip insert if a pending alert for the same (family, metric)
  // already exists. Prevents the parent inbox from flooding when the agent
  // re-invokes medical_context multiple times for a still-dropping metric.
  const { data: existing } = await client
    .from("ai_proposals")
    .select("id")
    .eq("family_id", input.familyId)
    .eq("task", "medical_trend_alert")
    .eq("status", "pending")
    .eq("is_deleted", false)
    .filter("input_payload->>metricKey", "eq", metricKey)
    .limit(1)
    .maybeSingle();
  if (existing?.id) return existing.id as string;

  const rationale = `Bear detected a ${Math.abs(
    trend.bandDelta,
  )}-band drop in ${metricKey} (${trend.firstBand} → ${trend.lastBand}). Please review with your pediatrician.`;
  const { data, error } = await client
    .from("ai_proposals")
    .insert({
      family_id: input.familyId,
      source: "bear_agent",
      task: "medical_trend_alert",
      target_type: "health_observation",
      input_payload: {
        metricKey,
        observations: input.ctx.observations.slice(0, 5),
      },
      proposed_patch: {},
      rationale,
      model: "bear-medical-context",
      status: "pending",
      created_by: input.createdBy,
    })
    .select("id")
    .single();
  if (error || !data) return null;
  return data.id as string;
}


// =============================================================================
// Drive Inbox 30-day stats (Phase 3B)
// =============================================================================

export type DriveInbox30dStats = {
  totalDocs: number;
  backfilledDocs: number;
  observationsCreated: number;
};

export async function getDriveInbox30dStats(
  familyId: string,
): Promise<DriveInbox30dStats & { moveFailedCount: number; scopeBlockedCount: number }> {
  const client = supabaseAdmin as any;
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();

  const { data: docs } = await client
    .from("documents_registry")
    .select("id, metadata")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .gte("created_at", since);

  const driveDocs = ((docs ?? []) as any[]).filter(
    (d) => d?.metadata?.source === "google_drive_ocr",
  );
  const backfilled = driveDocs.filter((d) => d?.metadata?.backfill_mode === true);

  const { count } = await client
    .from("health_observations")
    .select("id", { count: "exact", head: true })
    .eq("family_id", familyId)
    .eq("source", "ocr_drive")
    .eq("is_deleted", false)
    .gte("created_at", since);

  // Phase polish — count files stuck in Inbox because the Drive PATCH failed.
  // Scope-blocked detection is structural (metadata.move_error_code or
  // metadata.move_http_status === 403) with a legacy English-string fallback
  // for rows logged before that metadata was captured.
  const { data: failedRows } = await client
    .from("drive_ingest_log")
    .select("error, metadata")
    .eq("family_id", familyId)
    .eq("status", "processed_move_failed");
  const failed = (failedRows ?? []) as Array<{
    error: string | null;
    metadata: Record<string, unknown> | null;
  }>;
  const scopeBlockedCount = failed.filter((r) => {
    const meta = (r.metadata ?? {}) as Record<string, unknown>;
    if (meta.move_error_code === "scope_blocked") return true;
    if (typeof meta.move_http_status === "number" && meta.move_http_status === 403) return true;
    // Legacy fallback for rows written before the structured fields existed.
    const err = r.error ?? "";
    return err.includes("[403]") ||
      (err.includes("has not granted") && err.includes("write access"));
  }).length;

  return {
    totalDocs: driveDocs.length,
    backfilledDocs: backfilled.length,
    observationsCreated: count ?? 0,
    moveFailedCount: failed.length,
    scopeBlockedCount,
  };
}
