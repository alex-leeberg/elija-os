/**
 * Phase 8.6 — Timeline CSV export.
 * Streams a flat day-by-day CSV joining day_index counts/scores with
 * meltdown/clinic/document flags and dominant tags. Service-role read.
 *
 * Phase 6 update: accepts an optional explicit `dayDates` list. When present,
 * it ALWAYS wins over (fromDate, toDate) — explicit selection beats filters.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { berlinDateISO, berlinHHMM } from "@/lib/time/berlinNow";

export type ExportInput = {
  familyId: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  dayDates?: string[];
};

const HEADERS = [
  "day_date",
  "mood_avg",
  "sleep_avg",
  "event_count",
  "logbook_count",
  "nutrition_count",
  "planner_count",
  "health_count",
  "document_count",
  "has_clinic",
  "has_holiday",
  "has_document",
  "has_meltdown",
  "dominant_tags",
  "summary",
] as const;

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return csvCell(v.join("; "));
  const s = typeof v === "string" ? v : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function buildTimelineCsv(input: ExportInput): Promise<string> {
  const client = supabaseAdmin as any;
  const select =
    "day_date, mood_avg, sleep_avg, event_count, logbook_count, nutrition_count, planner_count, health_count, document_count, has_clinic, has_holiday, has_document, has_meltdown, dominant_tags, summary";

  let query = client
    .from("day_index")
    .select(select)
    .eq("family_id", input.familyId);

  if (input.dayDates && input.dayDates.length > 0) {
    // Explicit selection wins. Cap at 1000 rows defensively (Supabase default).
    query = query.in("day_date", input.dayDates.slice(0, 1000));
  } else {
    query = query.gte("day_date", input.fromDate).lte("day_date", input.toDate);
  }

  const { data, error } = await query.order("day_date", { ascending: false });

  if (error) throw new Error("timeline-export-load-failed");

  const lines: string[] = [HEADERS.join(",")];
  for (const r of (data ?? []) as any[]) {
    lines.push(
      HEADERS.map((h) => csvCell((r as Record<string, unknown>)[h])).join(","),
    );
  }
  return lines.join("\n") + "\n";
}

// ----------------------------------------------------------------------------
// Ticket #1 — Detailed Medications for PDF export
// ----------------------------------------------------------------------------

export type ExportMedicationRow = {
  dayDate: string; // YYYY-MM-DD Berlin
  timeHHmm: string; // HH:mm Berlin
  label: string; // health_metric_types.label
  dose: string; // formatted dose
};

/**
 * Pure helper — format a medication dose for the doctor-ready PDF.
 *
 * Order of precedence:
 *   1. `value_text` (free-form, e.g. "1 tablet", "5 mg / 5 ml")
 *   2. `value_numeric` + observation-level `unit`
 *   3. `value_numeric` + metric-type default `unit`
 *   4. bare `value_numeric` (stringified)
 *   5. "—" when nothing usable is present
 */
export function formatMedicationDose(
  valueNumeric: number | null | undefined,
  valueText: string | null | undefined,
  unit: string | null | undefined,
  typeUnit: string | null | undefined,
): string {
  const trimmedText =
    typeof valueText === "string" ? valueText.trim() : "";
  if (trimmedText.length > 0) return trimmedText;

  if (valueNumeric !== null && valueNumeric !== undefined && Number.isFinite(valueNumeric)) {
    const n = String(valueNumeric);
    const u = (unit ?? typeUnit ?? "").trim();
    return u.length > 0 ? `${n} ${u}` : n;
  }

  return "—";
}

export async function loadMedicationsForExport(
  input: ExportInput,
): Promise<ExportMedicationRow[]> {
  const client = supabaseAdmin as any;

  // Compute UTC bounds wide enough to cover Berlin-day edges (DST safe).
  // We over-fetch by ±1 day and bucket precisely on the JS side via berlinDateISO.
  const lowerDate = input.dayDates && input.dayDates.length > 0
    ? input.dayDates.slice().sort()[0]
    : input.fromDate;
  const upperDate = input.dayDates && input.dayDates.length > 0
    ? input.dayDates.slice().sort()[input.dayDates.length - 1]
    : input.toDate;

  const lowerTs = new Date(`${lowerDate}T00:00:00Z`);
  lowerTs.setUTCDate(lowerTs.getUTCDate() - 1);
  const upperTs = new Date(`${upperDate}T00:00:00Z`);
  upperTs.setUTCDate(upperTs.getUTCDate() + 2);

  const { data, error } = await client
    .from("health_observations")
    .select(
      "observed_at, value_numeric, value_text, unit, health_metric_types!inner(label, unit, category)",
    )
    .eq("family_id", input.familyId)
    .eq("is_deleted", false)
    .eq("health_metric_types.category", "medication")
    .gte("observed_at", lowerTs.toISOString())
    .lte("observed_at", upperTs.toISOString())
    .order("observed_at", { ascending: true })
    .limit(5000);

  if (error) {
    console.error("[timelineExport] loadMedicationsForExport failed", error);
    throw new Error("timeline-export-medications-load-failed");
  }

  const allowedSet =
    input.dayDates && input.dayDates.length > 0
      ? new Set(input.dayDates)
      : null;

  const rows: ExportMedicationRow[] = [];
  for (const r of (data ?? []) as any[]) {
    const observedAt = new Date(r.observed_at);
    if (Number.isNaN(observedAt.getTime())) continue;
    const dayDate = berlinDateISO(observedAt);
    if (allowedSet) {
      if (!allowedSet.has(dayDate)) continue;
    } else {
      if (dayDate < input.fromDate || dayDate > input.toDate) continue;
    }
    const type = r.health_metric_types ?? {};
    rows.push({
      dayDate,
      timeHHmm: berlinHHMM(observedAt),
      label: (type.label as string) ?? "",
      dose: formatMedicationDose(
        r.value_numeric ?? null,
        r.value_text ?? null,
        r.unit ?? null,
        (type.unit as string | null | undefined) ?? null,
      ),
    });
  }

  return rows;
}
