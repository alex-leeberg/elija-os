/**
 * Columns an edit of one day-log entry writes. PATCH semantics: a field the
 * edit did not send (`undefined`) is never written, so correcting one value can
 * never wipe another.
 */
export type DayLogPatchSource =
  | "nutrition_log_entries"
  | "health_observations"
  | "daily_metric_entries"
  | "daily_logbook_entries";

export type DayLogPatchInput = {
  valueNumeric?: number | null;
  valueText?: string | null;
  unit?: string | null;
};

export function buildDayLogPatch(source: DayLogPatchSource, input: DayLogPatchInput): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (source === "nutrition_log_entries") {
    if (input.valueNumeric !== undefined) patch["amount"] = input.valueNumeric;
    if (input.unit !== undefined) patch["unit"] = input.unit;
  } else if (source === "health_observations" || source === "daily_metric_entries") {
    if (input.valueNumeric !== undefined) patch["value_numeric"] = input.valueNumeric;
    if (input.valueText !== undefined) patch["value_text"] = input.valueText;
  } else if (input.valueText !== undefined) {
    patch["notes"] = input.valueText;
  }
  return patch;
}
