/**
 * Pure helpers — pick a provenance label for a rollup-only Tier-B day, and
 * decide whether a raw `health_observations` sample whose Berlin-local date
 * fell near a day boundary should be re-bucketed onto a neighbour day that
 * has a matching `documents_registry` row.
 *
 * Both helpers are deliberately framework-free so they can be unit-tested
 * without a DB.
 */

/** Same regex used by `lifeTimeline.server.ts#isMedical` — kept in sync. */
export const MEDICAL_DOC_TYPE_REGEX =
  /medical|lab|prescription|referral|imaging|arzt|klinik|rezept|befund|spz/;

export type DocRegistryRow = {
  dayDate: string; // YYYY-MM-DD (typically document_date)
  documentType: string | null;
  title: string | null;
  /** Optional issuer / clinic label from `documents_registry.metadata`. */
  originLabel?: string | null;
};

export type DocSource = {
  source: "google_drive_ocr";
  originLabel: string | null;
};

/**
 * Pre-aggregate documents-registry rows into a `dayDate → DocSource` map so
 * the rollup-synthesis loop can label a manual/legacy Tier-B day with the
 * actual document source instead of falsely claiming it's a manual entry.
 *
 * Rules:
 * - An empty `documentType` is treated as medical (matches existing
 *   isMedical() behaviour: the OCR pipeline is the only writer).
 * - First medical doc wins for a given day (deterministic for the same
 *   input ordering).
 */
export function buildDocsByDay(
  rows: readonly DocRegistryRow[],
): Map<string, DocSource> {
  const out = new Map<string, DocSource>();
  for (const r of rows) {
    const type = (r.documentType ?? "").toLowerCase().trim();
    const isMedical = type === "" || MEDICAL_DOC_TYPE_REGEX.test(type);
    if (!isMedical) continue;
    if (out.has(r.dayDate)) continue;
    const label =
      (r.originLabel ?? "").trim() ||
      (r.title ?? "").trim() ||
      null;
    out.set(r.dayDate, {
      source: "google_drive_ocr",
      originLabel: label,
    });
  }
  return out;
}

/**
 * Shift a YYYY-MM-DD calendar day by `n` days (UTC arithmetic — safe for
 * date-only strings, no DST surprises).
 */
export function shiftIsoDay(day: string, n: number): string {
  const t = Date.parse(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(t)) return day;
  const shifted = new Date(t + n * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Re-bucket a raw sample whose Berlin-local date sits near a day boundary
 * (likely timezone slop on an OCR-derived `document_date`) onto the
 * neighbour day if a medical document exists there and the parsed day has
 * none.
 *
 * Conservative window — only triggers when the raw `observed_at` UTC hour
 * is within ±2h of midnight, which is exactly the slop window for German
 * documents whose `document_date` got stored as UTC midnight.
 */
export function rebucketForDocNeighbor(
  parsedBerlinDay: string,
  observedAtIso: string,
  docDays: ReadonlySet<string>,
): string {
  if (docDays.has(parsedBerlinDay)) return parsedBerlinDay;
  const d = new Date(observedAtIso);
  const t = d.getTime();
  if (!Number.isFinite(t)) return parsedBerlinDay;
  const utcHour = d.getUTCHours();
  const nearBoundary = utcHour <= 2 || utcHour >= 22;
  if (!nearBoundary) return parsedBerlinDay;
  const prev = shiftIsoDay(parsedBerlinDay, -1);
  if (docDays.has(prev)) return prev;
  const next = shiftIsoDay(parsedBerlinDay, 1);
  if (docDays.has(next)) return next;
  return parsedBerlinDay;
}
