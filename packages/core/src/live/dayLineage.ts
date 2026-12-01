/**
 * dayLineage — who wins when two payloads of "today" disagree.
 *
 * Every reader of the live day used to arbitrate on `flow_revision` alone:
 * a payload with a LOWER revision than the one already applied was dropped as
 * stale. That is correct while the day row lives — the revision is a monotonic
 * counter written by the day-flow commands.
 *
 * It is catastrophically wrong the moment the day row is REPLACED. The public
 * demo rebuild deletes the sandbox day and materialises a fresh one whose
 * revision restarts at 1. A visitor whose browser had already applied
 * revision 15 therefore discarded every payload of the new day and kept
 * showing ticked-off and vetoed cards that no longer existed in the database.
 *
 * So the arbiter is the PAIR (dayId, revision): a different day id is a new
 * lineage and always wins; inside one lineage the revision still rules.
 *
 * Pure: no IO, no React.
 */

export type DayStamp = {
  /** `planned_days.id` — null when the payload carries no day (empty day). */
  dayId: string | null;
  /** `planned_days.flow_revision`. */
  revision: number;
};

/** True when `incoming` describes a different day row than `applied`. */
export function isDayLineageReset(applied: DayStamp | null, incoming: DayStamp): boolean {
  if (!applied) return false;
  if (!applied.dayId || !incoming.dayId) return false;
  return applied.dayId !== incoming.dayId;
}

/**
 * True when the reader may apply `incoming` over `applied`.
 * A new lineage always applies — otherwise a rebuild would be invisible.
 */
export function shouldApplyDayStamp(applied: DayStamp | null, incoming: DayStamp): boolean {
  if (!applied) return true;
  if (isDayLineageReset(applied, incoming)) return true;
  return incoming.revision >= applied.revision;
}
