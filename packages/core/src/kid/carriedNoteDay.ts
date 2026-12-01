/**
 * A bedtime card carried into the morning still belongs to the evening it
 * started: its note, sleep and health answers are filed on that day.
 */
export function noteDayKeyFor(
  metadata: { carried_from_night?: unknown; carried_from_date?: unknown } | null | undefined,
  planDate: string,
): string {
  const from = metadata?.carried_from_date;
  if (metadata?.carried_from_night === true && typeof from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    return from;
  }
  return planDate;
}
