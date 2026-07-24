/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Quick-log helper for the Health column drawer.
 * Inserts (or updates today's row for) weight / height / head_circumference
 * into `health_observations` against the matching `health_metric_types` row.
 *
 * Medical Data Integrity Epic — Phase 1:
 *   ALL writes into `health_observations` MUST go through `writeHealthObservation`.
 *   It is the single audit point that enforces the source whitelist,
 *   normalizes origin_label / source_document_id / externalId, and emits a
 *   uniform log line so we can grep one place if provenance ever drifts.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getCaregiverByUserId } from "./caregiverProfiles.server";
import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type HealthMetricKey = "weight" | "height" | "head_circumference";

const ALLOWED: HealthMetricKey[] = ["weight", "height", "head_circumference"];

/* ================================================================== */
/* writeHealthObservation — single audit point for health_observations */
/* ================================================================== */

export const HEALTH_OBSERVATION_SOURCES = [
  "manual",
  "agent",
  "apple_health",
  "health_auto_export",
  "ocr_drive",
  "lab_pdf",
  "document",
  "rollup",
] as const;
export type HealthObservationSource =
  (typeof HEALTH_OBSERVATION_SOURCES)[number];

export type WriteHealthObservationInput = {
  familyId: string;
  metricTypeId: string;
  source: HealthObservationSource;
  observedAt: string; // ISO
  valueNumeric?: number | null;
  valueText?: string | null;
  unit?: string | null;
  /** Free-form provenance label (caregiver name, device, brain rule, …). */
  originLabel?: string | null;
  /** Stable external identifier from the source system (Apple sample uuid,
   *  HAE row hash, doc:row, …). Stored in metadata.externalId for dedupe. */
  externalId?: string | null;
  /** FK → medical_documents.id when this observation was extracted from a doc. */
  sourceDocumentId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdBy?: string | null;
  updatedBy?: string | null;
};

export async function writeHealthObservation(
  input: WriteHealthObservationInput,
): Promise<{ id: string }> {
  if (!HEALTH_OBSERVATION_SOURCES.includes(input.source)) {
    throw new Error(`invalid-health-observation-source:${input.source}`);
  }
  if (!input.familyId || !input.metricTypeId || !input.observedAt) {
    throw new Error("write-health-observation-missing-required-fields");
  }
  const client = supabaseAdmin as any;
  const baseMeta = (input.metadata ?? {}) as Record<string, unknown>;
  // Keep externalId in metadata too for back-compat with any reader that
  // still inspects metadata.externalId; the canonical store is the column.
  const metadata = input.externalId
    ? { ...baseMeta, externalId: input.externalId }
    : baseMeta;

  const { data, error } = await client
    .from("health_observations")
    .insert({
      family_id: input.familyId,
      metric_type_id: input.metricTypeId,
      observed_at: input.observedAt,
      value_numeric: input.valueNumeric ?? null,
      value_text: input.valueText ?? null,
      unit: input.unit ?? null,
      source: input.source,
      origin_label: input.originLabel ?? null,
      source_document_id: input.sourceDocumentId ?? null,
      external_id: input.externalId ?? null,
      metadata,
      created_by: input.createdBy ?? null,
      updated_by: input.updatedBy ?? input.createdBy ?? null,
      is_deleted: false,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[writeHealthObservation] insert failed", {
      source: input.source,
      metricTypeId: input.metricTypeId,
      familyId: input.familyId,
      code: (error as { code?: string }).code,
      error: error.message,
    });
    const wrapped = new Error("health-write-failed");
    (wrapped as { cause?: unknown }).cause = error;
    (wrapped as { pgCode?: string }).pgCode = (error as { code?: string }).code;
    throw wrapped;
  }
  return { id: data!.id as string };
}

export type UpsertHealthInput = {
  metricKey: HealthMetricKey;
  valueNumeric: number;
  unit: string | null;
  observedAt?: string | null; // ISO; defaults to now()
  notes?: string | null;
};

export async function upsertHealthObservation(
  accessToken: string,
  input: UpsertHealthInput,
) {
  if (!ALLOWED.includes(input.metricKey)) throw new Error("invalid-health-metric");
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data: type, error: typeErr } = await client
    .from("health_metric_types")
    .select("id, unit")
    .eq("key", input.metricKey)
    .maybeSingle();
  if (typeErr || !type) throw new Error("metric-type-not-found");

  const observedAt = input.observedAt ?? new Date().toISOString();
  const caregiver = admin.userId
    ? await getCaregiverByUserId(admin.familyId, admin.userId).catch(() => null)
    : null;

  const unit = input.unit ?? type.unit ?? null;
  const { id } = await writeHealthObservation({
    familyId: admin.familyId,
    metricTypeId: type.id,
    source: "manual",
    observedAt,
    valueNumeric: input.valueNumeric,
    unit,
    originLabel: caregiver?.displayName ?? null,
    metadata: input.notes ? { notes: input.notes } : {},
    createdBy: admin.userId,
    updatedBy: admin.userId,
  });

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "health_observation_logged",
    source: "admin",
    severity: "notable",
    relatedId: id,
    createdBy: admin.userId,
    payload: {
      summary: `${input.metricKey} ${input.valueNumeric}${unit ?? ""}`,
      metricKey: input.metricKey,
      valueNumeric: input.valueNumeric,
      unit,
    },
  });

  return { ok: true as const, observationId: id };
}

/* ------------------------------------------------------------------ */
/* Bowel movement (text-valued health observation)                    */
/* ------------------------------------------------------------------ */

export type BowelConsistency = "soft" | "normal" | "hard";

export type UpsertBowelInput = {
  consistency: BowelConsistency;
  observedAt?: string | null;
  notes?: string | null;
};

async function getBowelMetricTypeId(client: any): Promise<string> {
  const { data, error } = await client
    .from("health_metric_types")
    .select("id")
    .eq("key", "bowel_movement")
    .maybeSingle();
  if (error || !data) throw new Error("bowel-metric-type-not-found");
  return data.id as string;
}

export async function upsertBowelObservation(
  accessToken: string,
  input: UpsertBowelInput,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const metricTypeId = await getBowelMetricTypeId(client);
  const observedAt = input.observedAt ?? new Date().toISOString();
  // Phase 3A — caregiver display name → origin_label
  const caregiver = admin.userId
    ? await getCaregiverByUserId(admin.familyId, admin.userId).catch(() => null)
    : null;

  const { id } = await writeHealthObservation({
    familyId: admin.familyId,
    metricTypeId,
    source: "manual",
    observedAt,
    valueText: input.consistency,
    originLabel: caregiver?.displayName ?? null,
    metadata: input.notes ? { notes: input.notes } : {},
    createdBy: admin.userId,
    updatedBy: admin.userId,
  });

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "health_observation_logged",
    source: "admin",
    severity: "notable",
    relatedId: id,
    createdBy: admin.userId,
    payload: {
      summary: `bowel_movement ${input.consistency}`,
      metricKey: "bowel_movement",
      valueText: input.consistency,
    },
  });

  return { ok: true as const, observationId: id };
}

export async function getLatestBowelObservation(
  accessToken: string,
  dayDate: string,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const metricTypeId = await getBowelMetricTypeId(client);

  const start = `${dayDate}T00:00:00.000Z`;
  const end = `${dayDate}T23:59:59.999Z`;

  const { data, error } = await client
    .from("health_observations")
    .select("id, value_text, observed_at, created_by, updated_at")
    .eq("family_id", admin.familyId)
    .eq("metric_type_id", metricTypeId)
    .eq("is_deleted", false)
    .gte("observed_at", start)
    .lte("observed_at", end)
    .order("observed_at", { ascending: false });
  if (error) {
    console.error("[health-observations] bowel list failed", error);
    return { ok: true as const, latest: null, count: 0 };
  }

  const rows = (data ?? []) as Array<{
    id: string;
    value_text: string | null;
    observed_at: string;
    created_by: string | null;
  }>;
  const latest = rows[0]
    ? {
        id: rows[0].id,
        consistency: (rows[0].value_text ?? null) as BowelConsistency | null,
        observedAt: rows[0].observed_at,
        createdBy: rows[0].created_by,
      }
    : null;

  return { ok: true as const, latest, count: rows.length };
}

/* ------------------------------------------------------------------ */
/* getLatestHealthObservation — seeds the wheel picker drawer with    */
/* the most recent value of a numeric metric for this admin's family. */
/* ------------------------------------------------------------------ */

export async function getLatestHealthObservation(
  accessToken: string,
  metricKey: HealthMetricKey,
) {
  if (!ALLOWED.includes(metricKey)) throw new Error("invalid-health-metric");
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data: type, error: typeErr } = await client
    .from("health_metric_types")
    .select("id, unit")
    .eq("key", metricKey)
    .maybeSingle();
  if (typeErr || !type) return { ok: true as const, latest: null };

  const { data, error } = await client
    .from("health_observations")
    .select("value_numeric, unit, observed_at")
    .eq("family_id", admin.familyId)
    .eq("metric_type_id", type.id)
    .eq("is_deleted", false)
    .not("value_numeric", "is", null)
    .order("observed_at", { ascending: false })
    .limit(1);
  if (error) {
    console.error("[health-observations] latest fetch failed", error);
    return { ok: true as const, latest: null };
  }
  const row = ((data ?? []) as Array<{
    value_numeric: number | string | null;
    unit: string | null;
    observed_at: string;
  }>)[0];
  if (!row || row.value_numeric == null) return { ok: true as const, latest: null };
  return {
    ok: true as const,
    latest: {
      valueNumeric: Number(row.value_numeric),
      unit: (row.unit ?? type.unit ?? null) as string | null,
      observedAt: row.observed_at,
    },
  };
}


/* ------------------------------------------------------------------ */
/* Agent-facing helpers (no accessToken; use familyId from ToolCtx)   */
/* ------------------------------------------------------------------ */

export type AgentHealthMetricKey =
  | "weight"
  | "height"
  | "head_circumference"
  | "bowel_movement"
  | "glucose"
  | "heart_rate"
  | "hrv"
  | "respiratory_rate"
  | "sleep_score"
  | "spo2";

export async function listHealthMetricKeysForAgent(): Promise<
  Array<{ key: string; unit: string | null }>
> {
  const client = supabaseAdmin as any;
  const { data, error } = await client
    .from("health_metric_types")
    .select("key, unit")
    .order("key", { ascending: true });
  if (error) return [];
  return (data ?? []) as Array<{ key: string; unit: string | null }>;
}

export type QueriedHealthObservation = {
  date: string; // YYYY-MM-DD
  observedAt: string; // ISO
  valueNumeric: number | null;
  valueText: string | null;
  unit: string | null;
};

export async function queryHealthObservationsForAgent(params: {
  familyId: string;
  metricKey: string;
  fromDate?: string | null;
  toDate?: string | null;
  limit?: number;
}): Promise<{ ok: true; metricKey: string; rows: QueriedHealthObservation[] } | { ok: false; error: string }> {
  const client = supabaseAdmin as any;
  const limit = Math.max(1, Math.min(50, params.limit ?? 14));

  const { data: type, error: typeErr } = await client
    .from("health_metric_types")
    .select("id, unit")
    .eq("key", params.metricKey)
    .maybeSingle();
  if (typeErr || !type) return { ok: false, error: "metric-type-not-found" };

  let q = client
    .from("health_observations")
    .select("observed_at, value_numeric, value_text, unit")
    .eq("family_id", params.familyId)
    .eq("metric_type_id", type.id)
    .eq("is_deleted", false)
    .order("observed_at", { ascending: false })
    .limit(limit);
  if (params.fromDate) q = q.gte("observed_at", `${params.fromDate}T00:00:00.000Z`);
  if (params.toDate) q = q.lte("observed_at", `${params.toDate}T23:59:59.999Z`);

  const { data, error } = await q;
  if (error) return { ok: false, error: error.message };

  const rows = ((data ?? []) as any[]).map((r) => ({
    date: String(r.observed_at).slice(0, 10),
    observedAt: r.observed_at as string,
    valueNumeric: r.value_numeric === null || r.value_numeric === undefined ? null : Number(r.value_numeric),
    valueText: (r.value_text ?? null) as string | null,
    unit: (r.unit ?? type.unit ?? null) as string | null,
  }));
  return { ok: true, metricKey: params.metricKey, rows };
}

export async function logHealthObservationForAgent(params: {
  familyId: string;
  userId: string | null;
  metricKey: string;
  valueNumeric: number;
  unit?: string | null;
  observedAt?: string | null;
  notes?: string | null;
  /** Phase 3A — brain-rule title or agent name that triggered the insert. */
  originLabel?: string | null;
}): Promise<{ ok: true; observationId: string } | { ok: false; error: string }> {
  const client = supabaseAdmin as any;
  const { data: type, error: typeErr } = await client
    .from("health_metric_types")
    .select("id, unit")
    .eq("key", params.metricKey)
    .maybeSingle();
  if (typeErr || !type) return { ok: false, error: "metric-type-not-found" };

  const observedAt = params.observedAt ?? new Date().toISOString();
  const unit = params.unit ?? type.unit ?? null;

  let observationId: string;
  try {
    const written = await writeHealthObservation({
      familyId: params.familyId,
      metricTypeId: type.id,
      source: "agent",
      observedAt,
      valueNumeric: params.valueNumeric,
      unit,
      originLabel: params.originLabel ?? "Bear-Brother",
      metadata: params.notes ? { notes: params.notes } : {},
      createdBy: params.userId,
      updatedBy: params.userId,
    });
    observationId = written.id;
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }

  await recordFamilyEvent({
    familyId: params.familyId,
    eventType: "health_observation_logged",
    source: "agent",
    severity: "notable",
    relatedId: observationId,
    createdBy: params.userId,
    payload: {
      summary: `${params.metricKey} ${params.valueNumeric}${unit ?? ""}`,
      metricKey: params.metricKey,
      valueNumeric: params.valueNumeric,
      unit,
    },
  });

  return { ok: true, observationId };
}

export function buildHealthObservationText(row: {
  observed_at: string | null;
  value_numeric: number | null;
  value_text: string | null;
  unit: string | null;
  metric_key: string | null;
}): string {
  const date = row.observed_at ? String(row.observed_at).slice(0, 10) : "—";
  const valStr =
    row.value_numeric !== null && row.value_numeric !== undefined
      ? `${row.value_numeric}${row.unit ? ` ${row.unit}` : ""}`
      : (row.value_text ?? "—");
  return `Health ${date} · ${row.metric_key ?? "metric"} ${valStr}`;
}

