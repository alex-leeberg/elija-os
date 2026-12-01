/**
 * drawerDraft — when a nested text-editor drawer may (re)seed its draft.
 *
 * A drawer field keeps a local draft that only commits on "Save". Seeding that
 * draft from the outer value on *every* value change clobbers in-flight typing
 * whenever the parent re-renders with a new value (e.g. an autosave or a
 * sibling edit landing while the editor is open) — the field appears to reject
 * keystrokes. The draft may therefore only be seeded on the closed → open
 * transition.
 */

export function shouldSeedDraft(previousOpen: boolean, nextOpen: boolean): boolean {
  return nextOpen && !previousOpen;
}
