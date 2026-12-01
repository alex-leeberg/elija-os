/**
 * The day's single logbook row (unique on family + date, soft-deleted rows
 * included). Every writer looks it up here so none tries a second insert.
 */
import type { LogbookEntryInput, LogbookRowForNote } from "@elija-os/core/autolog/logbookNoteWrite";
import { planLogbookEntryWrite } from "@elija-os/core/autolog/logbookNoteWrite";

export async function findDayLogbookRow(
  client: any,
  familyId: string,
  dayKey: string,
): Promise<LogbookRowForNote | null> {
  const { data, error } = await client
    .from("daily_logbook_entries")
    .select("id, notes, is_deleted")
    .eq("family_id", familyId)
    .eq("entry_date", dayKey)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`logbook-read-failed${error.code ? `:${error.code}` : ""}`);
  return data ? { id: data.id, notes: data.notes ?? null, isDeleted: Boolean(data.is_deleted) } : null;
}

/** Bear / SMS diary entry with PATCH semantics. Returns the row id or the db error. */
export async function writeDayLogbookEntry(
  client: any,
  ctx: { familyId: string; userId: string | null; dayKey: string },
  input: LogbookEntryInput,
): Promise<{ id: string | null; isNew: boolean; error: string | null }> {
  const existing = await findDayLogbookRow(client, ctx.familyId, ctx.dayKey);
  const plan = planLogbookEntryWrite(existing, input);
  if (plan.action === "insert") {
    const { data, error } = await client
      .from("daily_logbook_entries")
      .insert({ ...plan.fields, family_id: ctx.familyId, entry_date: ctx.dayKey, created_by: ctx.userId, updated_by: ctx.userId })
      .select("id")
      .single();
    return { id: data?.id ?? null, isNew: true, error: error ? `${error.code ?? ""} ${error.message}`.trim() : null };
  }
  const { error } = await client
    .from("daily_logbook_entries")
    .update({ ...plan.fields, updated_by: ctx.userId })
    .eq("id", plan.id)
    .eq("family_id", ctx.familyId);
  return { id: plan.id, isNew: false, error: error ? `${error.code ?? ""} ${error.message}`.trim() : null };
}
