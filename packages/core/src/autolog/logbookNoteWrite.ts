/**
 * logbookNoteWrite — how an evening note lands in the day's logbook.
 *
 * The logbook holds exactly ONE row per family and day (unique on
 * family + date, soft-deleted rows included). The morning sleep answer often
 * creates that row first, so a note must never insert a second one — it
 * writes into the row that is already there and touches nothing else on it.
 */

export type LogbookRowForNote = {
  id: string;
  notes: string | null;
  isDeleted: boolean;
};

export type LogbookNoteWrite =
  | { action: "insert"; notes: string }
  | { action: "patch"; id: string; notes: string }
  | { action: "revive"; id: string; notes: string };

/** Throws `autolog-missing-value` for empty text, like every other answer. */
export function planLogbookNoteWrite(
  existing: LogbookRowForNote | null,
  text: string | null | undefined,
): LogbookNoteWrite {
  const next = (text ?? "").trim();
  if (!next) throw new Error("autolog-missing-value");
  if (!existing) return { action: "insert", notes: next };
  if (existing.isDeleted) return { action: "revive", id: existing.id, notes: next };
  const previous = (existing.notes ?? "").trim();
  if (!previous || previous === next) return { action: "patch", id: existing.id, notes: next };
  return { action: "patch", id: existing.id, notes: `${previous}\n\n${next}` };
}

export type LogbookEntryInput = {
  sleepRating: number | null;
  moodRating: number | null;
  notes: string | null;
};

export type LogbookEntryWrite =
  | { action: "insert"; fields: Record<string, unknown> }
  | { action: "patch" | "revive"; id: string; fields: Record<string, unknown> };

/**
 * A bear/SMS diary entry: PATCH semantics on the day's single row. Only the
 * values the parent named are written; a note is appended, never overwritten;
 * a soft-deleted row is revived clean instead of blocking a second insert.
 */
export function planLogbookEntryWrite(
  existing: LogbookRowForNote | null,
  input: LogbookEntryInput,
): LogbookEntryWrite {
  const text = (input.notes ?? "").trim();
  const fields: Record<string, unknown> = {};
  if (input.sleepRating !== null) fields.sleep_rating = input.sleepRating;
  if (input.moodRating !== null) fields.mood_rating = input.moodRating;
  if (!existing) {
    if (text) fields.notes = text;
    return { action: "insert", fields };
  }
  if (existing.isDeleted) {
    return {
      action: "revive",
      id: existing.id,
      fields: { sleep_rating: null, mood_rating: null, notes: text || null, ...fields, is_deleted: false },
    };
  }
  if (text) fields.notes = planLogbookNoteWrite(existing, text).notes;
  return { action: "patch", id: existing.id, fields };
}
