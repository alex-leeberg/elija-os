/**
 * Wave 5 · Batch B — pure retention/purge predicates.
 *
 * Kept side-effect free so the rules that decide *what gets destroyed* are
 * unit-testable without Storage or Postgres. The engine in `gdpr.server.ts`
 * owns the I/O; this module owns the judgement.
 */

/** Buckets whose objects are laid out under a `<family_id>/…` prefix. */
export const FAMILY_PREFIXED_BUCKETS = [
  "medical-documents",
  "symbol-assets",
  "gdpr-exports",
  "avatars",
  "audio-assets",
  "brand-assets",
] as const;

/** How long a generated GDPR export bundle may live in the bucket. */
export const EXPORT_RETENTION_DAYS = 7;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Guard rail: storage deletion may only ever target a well-formed family
 * prefix. Anything else (empty string, `..`, a bare slash, a non-uuid folder
 * such as `rls-verification`) must be refused so a malformed caller can never
 * wipe a whole bucket.
 */
export function assertFamilyPrefix(familyId: string): string {
  if (!UUID_RE.test(familyId)) {
    throw new Error(`gdpr-storage-purge: refusing non-uuid family prefix "${familyId}"`);
  }
  return familyId;
}

export interface StorageObjectLike {
  name: string;
  created_at?: string | null;
  updated_at?: string | null;
}

/**
 * True when an export bundle has outlived {@link EXPORT_RETENTION_DAYS}.
 * Objects without a usable timestamp are kept (fail-safe: never destroy
 * something we cannot date).
 */
export function isExpiredExportObject(
  object: StorageObjectLike,
  now: Date,
  ttlDays = EXPORT_RETENTION_DAYS,
): boolean {
  const stamp = object.created_at ?? object.updated_at ?? null;
  if (!stamp) return false;
  const created = new Date(stamp).getTime();
  if (!Number.isFinite(created)) return false;
  return now.getTime() - created > ttlDays * 24 * 60 * 60 * 1000;
}

/**
 * Wave 10 · Theme Store — shared-object retention.
 *
 * Symbol Theme Store forks deliberately share the ORIGIN family's
 * `storage_path` (zero byte duplication). A naive prefix purge would therefore
 * blank installed symbols in every OTHER tenant that installed the set. Any
 * path still referenced by a foreign, non-deleted `symbol_assets` row must
 * survive the purge — the row that pointed at it from the erased family is
 * gone, so nothing links the object back to the erased tenant any more.
 */
export function partitionPurgeablePaths(
  paths: readonly string[],
  retainedPaths: readonly string[],
): { purge: string[]; retained: string[] } {
  const keep = new Set(retainedPaths);
  const purge: string[] = [];
  const retained: string[] = [];
  for (const path of paths) {
    if (keep.has(path)) retained.push(path);
    else purge.push(path);
  }
  return { purge, retained };
}
