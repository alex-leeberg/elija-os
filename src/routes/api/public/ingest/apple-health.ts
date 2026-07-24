/**
 * Phase 9.6 + Dual-Stream — Apple Health ingest webhook.
 *
 * Security:
 *   - Header `x-apple-health-secret` must equal env `APPLE_HEALTH_INGEST_SECRET`.
 *   - Header `x-family-token` must equal `family_settings.apple_health_token` for that family.
 *   - Both checks use timing-safe comparison.
 *
 * Dual schema support (auto-detected):
 *
 *   A) Shortcut JSON (manual / hourly Time-of-Day automations):
 *      { familyId, samples: [{ key, value, observedAt, unit?, source? }, ...] }
 *
 *   B) Health Auto Export JSON (continuous 5-min REST automation):
 *      { data: { metrics: [
 *          { name, units, data: [{ date, qty | Avg, Min?, Max? }, ...] },
 *          ...
 *      ] } }
 *      + headers must still carry x-family-token (we resolve familyId from token).
 *
 * Both streams map into `health_observations` with the same dedupe rule
 * (family_id, metric_type_id, observed_at).
 */
import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { writeHealthObservation } from "@/server/healthObservations.server";

// ---------- Schema A: native Shortcut ----------
const SampleSchema = z.object({
  key: z.string().min(1).max(40),
  value: z.number().finite(),
  observedAt: z.string().min(8),
  unit: z.string().max(20).optional(),
  source: z.string().max(40).optional(),
});

const ShortcutPayloadSchema = z.object({
  familyId: z.string().uuid(),
  samples: z.array(SampleSchema).min(1).max(500),
});

// ---------- Schema B: Health Auto Export ----------
// `date` is canonical for numeric metrics; `startDate`/`endDate` + string
// `value` come on sleep_analysis records. We accept all of them via passthrough
// so HAE schema drift doesn't break ingest.
const HAEDatumSchema = z
  .object({
    date: z.string().min(8).optional(),
    startDate: z.string().min(8).optional(),
    endDate: z.string().min(8).optional(),
    qty: z.number().finite().optional(),
    Avg: z.number().finite().optional(),
    Min: z.number().finite().optional(),
    Max: z.number().finite().optional(),
    value: z.union([z.string().max(40), z.number().finite()]).optional(),
    source: z.string().max(80).optional(),
  })
  .passthrough();

const HAEMetricSchema = z.object({
  name: z.string().min(1).max(60),
  units: z.string().max(20).optional(),
  data: z.array(HAEDatumSchema).max(2000),
});

const HAEPayloadSchema = z.object({
  data: z.object({
    metrics: z.array(HAEMetricSchema).min(1).max(50),
  }),
});

/**
 * Map Health Auto Export metric names → our `health_metric_types.key`.
 *
 * Numeric streams. `sleep_analysis` is handled separately by
 * `extractHAESleep()` because it is categorical (phase strings) and a
 * dedicated `sleep_score` metric written to `health_observations` against
 * the `sleep_score` type id.
 */
const HAE_KEY_MAP: Record<string, string> = {
  heart_rate: "heart_rate",
  resting_heart_rate: "heart_rate",
  walking_heart_rate_average: "heart_rate",
  // SpO2 variants — HAE has shipped at least these key spellings depending on
  // locale + app version. Map everything we know to one internal key.
  oxygen_saturation: "spo2",
  blood_oxygen_saturation: "spo2",
  oxygen_saturation_percentage: "spo2",
  spo2: "spo2",
  blutsauerstoffsaettigung: "spo2",
  blutsauerstoffsättigung: "spo2",
  sauerstoffsaettigung: "spo2",
  sauerstoffsättigung: "spo2",
  heart_rate_variability: "hrv",
  heart_rate_variability_sdnn: "hrv",
  respiratory_rate: "respiratory_rate",
  blood_glucose: "glucose",
};

/**
 * Normalize HAE phase labels into the lowercase tokens that
 * `sleep-guardian` and `morningReadiness` already understand:
 * awake / in_bed_awake / asleep / core / deep / rem
 */
const HAE_SLEEP_PHASE_MAP: Record<string, string> = {
  // English (HAE default)
  awake: "awake",
  inbed: "in_bed_awake",
  "in bed": "in_bed_awake",
  asleep: "asleep",
  core: "core",
  deep: "deep",
  rem: "rem",
  // German (HAE inherits iOS locale → "Wach", "Im Bett", "Kern", "Tief", "REM")
  wach: "awake",
  "im bett": "in_bed_awake",
  schlafend: "asleep",
  schlaf: "asleep",
  kern: "core",
  tief: "deep",
  tiefschlaf: "deep",
};

/**
 * Health Auto Export emits dates like "2026-05-17 10:00:00 +0200".
 * Normalize to ISO 8601 so Postgres accepts it. Tolerate plain ISO too.
 */
export function normalizeObservedAt(raw: string): string {
  const trimmed = raw.trim();
  // Already ISO-like? Trust it.
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed;
  // "YYYY-MM-DD HH:mm:ss +HHMM" or "+HH:MM"
  const m = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*([+-]\d{2}):?(\d{2})?$/,
  );
  if (m) {
    const [, y, mo, d, hh, mm, ss, tzH, tzM] = m;
    return `${y}-${mo}-${d}T${hh}:${mm}:${ss}${tzH}:${tzM ?? "00"}`;
  }
  // Last resort — let Date try.
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  return trimmed; // will likely 400 downstream
}

type NormalizedSample = {
  key: string;
  value: number;
  observedAt: string;
  unit?: string;
  source?: string;
};

type NormalizedSleepSample = {
  /** Always "sleep_phase". */
  key: "sleep_phase";
  /** Lowercase token: awake / in_bed_awake / asleep / core / deep / rem. */
  phase: string;
  observedAt: string;
  /** Slice duration in minutes derived from startDate/endDate; defaults to 1. */
  durationMinutes: number;
  source?: string;
};

export type FlattenResult = {
  samples: NormalizedSample[];
  /** HAE metric names we did NOT recognize. Surfaced in the ingest response
   *  so we can spot localized / renamed streams (e.g. German SpO2 key)
   *  without grepping production logs. */
  unknownMetrics: string[];
};

/** Strip an Apple/HAE `HKCategoryValueSleepAnalysis` prefix if present, and
 *  lowercase so the phase map can match locale-cased variants. */
function normalizePhaseLabel(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^HKCategoryValueSleepAnalysis/i, "");
  return stripped.toLowerCase();
}

/**
 * Flatten HAE numeric metrics into `health_observations` rows.
 * Applies:
 *   - SpO2 fraction → percent normalization (≤1 → ×100)
 *   - SpO2 physiologic range guard (70 ≤ v ≤ 100); out-of-range rows dropped
 *   - sleep_analysis handled separately (see `extractHAESleep`)
 *
 * Also returns the list of HAE metric names that did not match any mapped
 * key, so the POST handler can echo them back to the caller for diagnostics.
 */
export function flattenHAE(payload: z.infer<typeof HAEPayloadSchema>): FlattenResult {
  const out: NormalizedSample[] = [];
  const unknown = new Set<string>();
  for (const m of payload.data.metrics) {
    if (m.name === "sleep_analysis") continue; // handled by extractHAESleep
    const mapped = HAE_KEY_MAP[m.name] ?? HAE_KEY_MAP[m.name.toLowerCase()];
    if (!mapped) {
      unknown.add(m.name);
      continue;
    }
    for (const d of m.data) {
      let value =
        typeof d.qty === "number" ? d.qty : typeof d.Avg === "number" ? d.Avg : null;
      if (value === null || !Number.isFinite(value)) continue;
      // SpO2 unit normalization: HAE versions emit either a percent (0–100)
      // or a fraction (0–1). Anything ≤1 is treated as a fraction and scaled
      // to a percent so downstream alarms and analytics see one consistent
      // unit.
      if (mapped === "spo2") {
        if (value <= 1) value = value * 100;
        // Physiologic guard: anything outside 70..100 is sensor noise
        // (HAE occasionally emits 0 when the read fails).
        if (value < 70 || value > 100) continue;
      }
      const observedRaw = d.date ?? d.startDate;
      if (!observedRaw) continue;
      out.push({
        key: mapped,
        value,
        observedAt: normalizeObservedAt(observedRaw),
        unit: m.units,
        source: d.source ?? "health_auto_export",
      });
    }
  }
  return { samples: out, unknownMetrics: Array.from(unknown).sort() };
}

/**
 * Extract `sleep_analysis` records → one observation per phase slice.
 * Stored against the `sleep_phase` metric_type with:
 *   - `value_numeric` = slice duration in minutes (derived from endDate − startDate)
 *   - `value_text`   = normalized phase token (English: awake/core/deep/rem/...)
 *   - `metadata.stage` mirrors `value_text` so the Live drawer (which reads
 *      `metadata.stage`) and `sleep-guardian` (which reads `value_text`) both work.
 */
export function extractHAESleep(
  payload: z.infer<typeof HAEPayloadSchema>,
): NormalizedSleepSample[] {
  const out: NormalizedSleepSample[] = [];
  for (const m of payload.data.metrics) {
    if (m.name !== "sleep_analysis") continue;
    for (const d of m.data) {
      const rawPhase = typeof d.value === "string" ? d.value : null;
      if (!rawPhase) continue;
      const normalizedKey = normalizePhaseLabel(rawPhase);
      const phase = HAE_SLEEP_PHASE_MAP[normalizedKey] ?? normalizedKey;
      const observedRaw = d.startDate ?? d.date;
      if (!observedRaw) continue;
      // Compute duration from start/end; fall back to 1 minute when HAE
      // omits endDate (legacy schema). Cap to a sane upper bound so a
      // malformed payload can't add an 18-hour "Deep" slice.
      let durationMinutes = 1;
      if (d.startDate && d.endDate) {
        const start = new Date(normalizeObservedAt(d.startDate)).getTime();
        const end = new Date(normalizeObservedAt(d.endDate)).getTime();
        if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
          durationMinutes = Math.max(1, Math.min(720, Math.round((end - start) / 60000)));
        }
      }
      out.push({
        key: "sleep_phase",
        phase,
        observedAt: normalizeObservedAt(observedRaw),
        durationMinutes,
        source: d.source ?? "health_auto_export",
      });
    }
  }
  return out;
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export const Route = createFileRoute("/api/public/ingest/apple-health")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rootSecret = process.env.APPLE_HEALTH_INGEST_SECRET;
        if (!rootSecret) {
          return Response.json(
            { ok: false, error: "ingest-not-configured" },
            { status: 503 },
          );
        }
        const headerSecret = request.headers.get("x-apple-health-secret") ?? "";
        if (!safeEqual(headerSecret, rootSecret)) {
          return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
        }
        const familyToken = request.headers.get("x-family-token") ?? "";
        if (!familyToken) {
          return Response.json({ ok: false, error: "family-token-required" }, { status: 401 });
        }

        // Parse body once
        let raw: unknown;
        try {
          raw = await request.json();
        } catch (err) {
          return Response.json(
            { ok: false, error: "invalid-json", detail: (err as Error).message },
            { status: 400 },
          );
        }

        // ---- Auto-detect schema ----
        const isHAE =
          !!raw &&
          typeof raw === "object" &&
          "data" in (raw as Record<string, unknown>) &&
          !!(raw as { data?: { metrics?: unknown } }).data &&
          Array.isArray((raw as { data?: { metrics?: unknown } }).data?.metrics);

        const client = supabaseAdmin as any;

        // Resolve family from the token (HAE has no familyId in body; Shortcut does — we still
        // verify both agree).
        const { data: settings } = await client
          .from("family_settings")
          .select("apple_health_token, family_id")
          .eq("apple_health_token", familyToken)
          .maybeSingle();
        if (!settings?.apple_health_token || !safeEqual(settings.apple_health_token, familyToken)) {
          return Response.json({ ok: false, error: "family-token-mismatch" }, { status: 401 });
        }
        const familyIdFromToken: string = settings.family_id;

        let samples: NormalizedSample[];
        let sleepSamples: NormalizedSleepSample[] = [];
        let unknownMetrics: string[] = [];
        let schemaUsed: "shortcut" | "health_auto_export";

        if (isHAE) {
          let parsed: z.infer<typeof HAEPayloadSchema>;
          try {
            parsed = HAEPayloadSchema.parse(raw);
          } catch (err) {
            return Response.json(
              { ok: false, error: "invalid-payload-hae", detail: (err as Error).message },
              { status: 400 },
            );
          }
          const flat = flattenHAE(parsed);
          samples = flat.samples;
          unknownMetrics = flat.unknownMetrics;
          sleepSamples = extractHAESleep(parsed);
          schemaUsed = "health_auto_export";
          if (unknownMetrics.length > 0) {
            // One line per request — easy to grep ("apple-health unknown metrics")
            // and surfaced in the JSON response below for the HAE app to display.
            console.warn(
              `apple-health unknown metrics for family ${familyIdFromToken}: ${unknownMetrics.join(", ")}`,
            );
          }
          if (samples.length === 0 && sleepSamples.length === 0) {
            return Response.json({
              ok: true,
              schema: schemaUsed,
              inserted: 0,
              skipped: 0,
              unknownMetrics,
            });
          }
        } else {
          let parsed: z.infer<typeof ShortcutPayloadSchema>;
          try {
            parsed = ShortcutPayloadSchema.parse(raw);
          } catch (err) {
            return Response.json(
              { ok: false, error: "invalid-payload-shortcut", detail: (err as Error).message },
              { status: 400 },
            );
          }
          if (parsed.familyId !== familyIdFromToken) {
            return Response.json(
              { ok: false, error: "family-token-mismatch" },
              { status: 401 },
            );
          }
          samples = parsed.samples;
          schemaUsed = "shortcut";
        }

        // Resolve metric type ids (numeric streams + sleep_phase if needed)
        const keys = [
          ...new Set([
            ...samples.map((s) => s.key),
            ...(sleepSamples.length ? ["sleep_phase"] : []),
          ]),
        ];
        const { data: types } = await client
          .from("health_metric_types")
          .select("id, key")
          .in("key", keys)
          .eq("is_deleted", false);
        const typeIdByKey = new Map<string, string>(
          ((types ?? []) as Array<{ id: string; key: string }>).map((r) => [r.key, r.id]),
        );

        let inserted = 0;
        let skipped = 0;
        // In-batch dedupe: HAE often re-sends overlapping windows so the
        // same (metric, timestamp) appears twice in one payload. The DB
        // pre-check below can't catch both because neither row is committed
        // when the second SELECT runs.
        const seenNumeric = new Set<string>();
        for (const s of samples) {
          const typeId = typeIdByKey.get(s.key);
          if (!typeId) {
            skipped++;
            continue;
          }
          const dedupeKey = `${typeId}|${s.observedAt}`;
          if (seenNumeric.has(dedupeKey)) {
            skipped++;
            continue;
          }
          seenNumeric.add(dedupeKey);
          // Dedupe within (family, metric, observedAt)
          const { data: dup } = await client
            .from("health_observations")
            .select("id")
            .eq("family_id", familyIdFromToken)
            .eq("metric_type_id", typeId)
            .eq("observed_at", s.observedAt)
            .limit(1);
          if (dup && dup.length) {
            skipped++;
            continue;
          }
          // Phase 3A — keep `source` as the categorical bucket the provenance
          // whitelist recognizes, and stash the device-supplied free-form
          // label (e.g. "Apple Watch von Elija") in `origin_label`.
          const deviceLabel =
            typeof s.source === "string" &&
            s.source &&
            s.source !== "apple_health" &&
            s.source !== "health_auto_export"
              ? s.source
              : null;
          try {
            await writeHealthObservation({
              familyId: familyIdFromToken,
              metricTypeId: typeId,
              source:
                schemaUsed === "health_auto_export"
                  ? "health_auto_export"
                  : "apple_health",
              observedAt: s.observedAt,
              valueNumeric: s.value,
              unit: s.unit ?? null,
              originLabel: deviceLabel,
              externalId: `${s.key}:${s.observedAt}`,
            });
          } catch {
            skipped++;
            continue;
          }
          inserted++;
        }

        // ---- Sleep phases (categorical) ----
        let sleepInserted = 0;
        let sleepSkipped = 0;
        const sleepPhaseTypeId = typeIdByKey.get("sleep_phase");
        if (sleepPhaseTypeId) {
          // In-batch dedupe key includes phase so we don't drop two adjacent
          // slices that happen to start at the same instant with different stages.
          const seenSleep = new Set<string>();
          for (const s of sleepSamples) {
            const dedupeKey = `${s.observedAt}|${s.phase}`;
            if (seenSleep.has(dedupeKey)) {
              sleepSkipped++;
              continue;
            }
            seenSleep.add(dedupeKey);
            const { data: dup } = await client
              .from("health_observations")
              .select("id")
              .eq("family_id", familyIdFromToken)
              .eq("metric_type_id", sleepPhaseTypeId)
              .eq("observed_at", s.observedAt)
              .limit(1);
            if (dup && dup.length) {
              sleepSkipped++;
              continue;
            }
            const sleepDeviceLabel =
              typeof s.source === "string" &&
              s.source &&
              s.source !== "apple_health" &&
              s.source !== "health_auto_export"
                ? s.source
                : null;
            try {
              await writeHealthObservation({
                familyId: familyIdFromToken,
                metricTypeId: sleepPhaseTypeId,
                source: "health_auto_export",
                observedAt: s.observedAt,
                // Duration in minutes — sleep-guardian sums these into the
                // nightly rollup; LiveBiometrics reads from the rollup too.
                valueNumeric: s.durationMinutes,
                valueText: s.phase,
                unit: "min",
                originLabel: sleepDeviceLabel,
                // Mirror the phase under metadata.stage so the legacy
                // LiveBiometrics drawer (which reads metadata.stage) renders
                // immediately without a separate migration.
                metadata: { stage: s.phase, durationMinutes: s.durationMinutes },
                externalId: `sleep_phase:${s.observedAt}:${s.phase}`,
              });
            } catch {
              sleepSkipped++;
              continue;
            }
            sleepInserted++;
          }
        } else {
          sleepSkipped = sleepSamples.length;
        }

        return Response.json({
          ok: true,
          schema: schemaUsed,
          inserted,
          skipped,
          sleepInserted,
          sleepSkipped,
          unknownMetrics,
        });
      },
    },
  },
});
