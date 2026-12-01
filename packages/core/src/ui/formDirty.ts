/**
 * formDirty — "may this editor close without asking?"
 *
 * A swipe-down closes a Vaul drawer instantly. For a long activity form that
 * silently destroys minutes of work (an AI image prompt, a parent memo), so the
 * editor asks before discarding — but ONLY when something actually changed,
 * because a confirmation on every close is noise that trains people to tap it
 * away.
 *
 * The comparison is value-based and order-insensitive for arrays of primitives
 * (tag chips reorder while you pick them without being a real change).
 */

function normalizeScalar(value: unknown): unknown {
  if (typeof value === "string") return value.trim();
  if (value === undefined) return null;
  return value;
}

function equalValues(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    const left = a.map((v) => JSON.stringify(normalizeScalar(v))).sort();
    const right = b.map((v) => JSON.stringify(normalizeScalar(v))).sort();
    return left.every((v, i) => v === right[i]);
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    return isFormDirty(a as Record<string, unknown>, b as Record<string, unknown>) === false;
  }
  return normalizeScalar(a) === normalizeScalar(b);
}

/** True when `current` differs from the snapshot taken when the form opened. */
export function isFormDirty(
  snapshot: Record<string, unknown> | null | undefined,
  current: Record<string, unknown> | null | undefined,
): boolean {
  if (!snapshot || !current) return false;
  const keys = new Set([...Object.keys(snapshot), ...Object.keys(current)]);
  for (const key of keys) {
    if (!equalValues(snapshot[key], current[key])) return true;
  }
  return false;
}
