/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Phase 5 — Bulk-log health observations across many days in a single round-trip.
 *
 * - One batched INSERT into `health_observations`.
 * - One batched INSERT into `family_events` (shared `bulk_origin_id` so the
 *   RAG worker can collapse the batch into a single ingestion job and avoid
 *   N+1 flooding).
 * - One UPDATE on `day_index.updated_at` for the distinct affected days so
 *   downstream materializers re-pick the dates exactly once.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCaregiverByUserId } from "./caregiverProfiles.server";
import { recordFamilyEventsBatch } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import {
  BIOMETRIC_METRIC_KEYS,
  BULK_MAX_DAYS,
  combineDayAndLocalTimeToIso,
} from "@/lib/timeline/bulkObservations";
import { isFutureDay } from "@/lib/timeline/futureDayPolicy";

export type BulkLogInput = {
  /** Metric key (must exist in `health_metric_types`). */
  metricKey: string;
  /** YYYY-MM-DD strings. Must be 1..BULK_MAX_DAYS unique values. */
  dates: string[];
  /** Numeric value applied to every day (mutually exclusive with textValue). */
  valueNumeric?: number | null;
  /** Text value (e.g. bowel consistency). */
  valueText?: string | null;
  unit?: string | null;
  notes?: string | null;
  /** Local hour-of-day the observation should be timestamped at. Defaults 12. */
  observedAtHour?: number;
  /** Local minute-of-hour. Defaults 0. */
  observedAtMinute?: number;
};

export type BulkLogResult =
  | {
      ok: true;
      inserted: number;
      affectedDays: number;
      bulkOriginId: string;
    }
  | { ok: false; error: string };

export async function bulkLogHealthObservations(
  accessToken: string,
  input: BulkLogInput,
): Promise<BulkLogResult> {
  const dates = Array.from(new Set(input.dates));
  if (dates.length === 0) return { ok: false, error: "empty-selection" };
  if (dates.length > BULK_MAX_DAYS) {
    return { ok: false, error: `too-many-days (max ${BULK_MAX_DAYS})` };
  }
  if (BIOMETRIC_METRIC_KEYS.has(input.metricKey)) {
    const future = dates.filter((d) => isFutureDay(d));
    if (future.length > 0) return { ok: false, error: "biometric-on-future" };
  }
  if (
    (input.valueNumeric == null || !Number.isFinite(input.valueNumeric)) &&
    !input.valueText
  ) {
    return { ok: false, error: "missing-value" };
  }

  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  // Phase 3A — stamp the caregiver display name as origin_label so chips
  // render "Mama" / "Papa" instead of the generic "Manuell eingetragen".
  const caregiver = admin.userId
    ? await getCaregiverByUserId(admin.familyId, admin.userId).catch(() => null)
    : null;
  const originLabel = caregiver?.displayName ?? null;

  const { data: type, error: typeErr } = await client
    .from("health_metric_types")
    .select("id, unit, key")
    .eq("key", input.metricKey)
    .maybeSingle();
  if (typeErr || !type) return { ok: false, error: "metric-type-not-found" };

  const bulkOriginId = crypto.randomUUID();
  const unit = input.unit ?? type.unit ?? null;
  const hourLocal = input.observedAtHour ?? 12;
  const minuteLocal = input.observedAtMinute ?? 0;
  // Build a per-day local→UTC ISO timestamp. Same contract as
  // `combineDayWithTime` used by the single-entry HealthLoggingDrawer, so
  // single + bulk entries land at the same wall-clock instant for the PO.
  const observedAtFor = (d: string) =>
    combineDayAndLocalTimeToIso(d, hourLocal, minuteLocal);

  const rows = dates.map((d) => ({
    family_id: admin.familyId,
    metric_type_id: type.id,
    observed_at: observedAtFor(d),
    value_numeric: input.valueNumeric ?? null,
    value_text: input.valueText ?? null,
    unit,
    source: "manual_bulk",
    origin_label: originLabel,
    metadata: {
      bulk_origin_id: bulkOriginId,
      ...(input.notes ? { notes: input.notes } : {}),
    },
    created_by: admin.userId,
    updated_by: admin.userId,
    is_deleted: false,
  }));

  const { data: inserted, error: insErr } = await client
    .from("health_observations")
    .insert(rows)
    .select("id");
  if (insErr) {
    console.error("[bulk-log] health insert failed", insErr);
    return { ok: false, error: "bulk-insert-failed" };
  }

  const summary =
    input.valueNumeric != null
      ? `${input.metricKey} ${input.valueNumeric}${unit ?? ""}`
      : `${input.metricKey} ${input.valueText ?? ""}`;

  await recordFamilyEventsBatch(
    dates.map((d, i) => ({
      familyId: admin.familyId,
      eventType: "health_observation_logged",
      source: "admin",
      severity: "notable",
      relatedId: (inserted ?? [])[i]?.id ?? null,
      occurredAt: observedAtFor(d),
      createdBy: admin.userId,
      payload: {
        summary,
        metricKey: input.metricKey,
        valueNumeric: input.valueNumeric ?? null,
        valueText: input.valueText ?? null,
        unit,
        bulkOriginId,
        bulkDayCount: dates.length,
      },
    })),
  );

  // Single bump per distinct affected day.
  try {
    await client
      .from("day_index")
      .update({ updated_at: new Date().toISOString() })
      .eq("family_id", admin.familyId)
      .in("day_date", dates);
  } catch (err) {
    console.error("[bulk-log] day_index touch failed (non-fatal)", err);
  }

  return {
    ok: true,
    inserted: (inserted ?? []).length,
    affectedDays: dates.length,
    bulkOriginId,
  };
}
