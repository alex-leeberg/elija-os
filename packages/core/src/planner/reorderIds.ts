/**
 * Reorder payload hygiene.
 *
 * A freshly inserted row carries an optimistic client id (`optimistic-…`) until
 * the server round-trip returns its real uuid. Sending such an id to the
 * reorder function fails Zod validation ("Invalid uuid") and the drag looks
 * broken. Callers use this to detect the "still saving" window and retry after
 * the refetch instead of surfacing a technical error.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPersistedItemId(id: string | null | undefined): boolean {
  return typeof id === "string" && UUID_RE.test(id);
}

/** True when at least one id has no database identity yet. */
export function hasUnsavedItemId(ids: ReadonlyArray<string | null | undefined>): boolean {
  return ids.some((id) => !isPersistedItemId(id));
}
