/**
 * Wave 3 — Backup content assertion.
 *
 * A backup that runs successfully but silently omits core tables is a
 * disaster disguised as a green check. This module is the pure predicate:
 * given the per-table summaries the backup engine produced, does the
 * bundle actually contain the tables we cannot live without?
 *
 * Rules:
 *   - every CORE_BACKUP_TABLES entry must be present in the summaries
 *   - it must not have failed
 *   - it must not have been skipped
 *   - `families` and `health_observations` must contain at least one row
 *     (an empty core table means the dump silently paginated to nothing);
 *     `wallet_ledger` may legitimately be empty on a fresh instance.
 *
 * Pure and side-effect free so it is unit-testable without R2 or Postgres.
 */

export const CORE_BACKUP_TABLES = [
  "families",
  "health_observations",
  "wallet_ledger",
] as const;

/** Core tables that must additionally be non-empty. */
export const NON_EMPTY_CORE_TABLES = ["families", "health_observations"] as const;

export interface BackupContentInput {
  tables: Array<{ table: string; rows: number; error?: string }>;
  skipped?: Array<{ table: string }>;
  failures?: Array<{ table: string }>;
}

export function assertBackupContent(input: BackupContentInput): string[] {
  const problems: string[] = [];
  const byName = new Map(input.tables.map((t) => [t.table, t]));
  const skipped = new Set((input.skipped ?? []).map((s) => s.table));
  const failed = new Set((input.failures ?? []).map((f) => f.table));

  for (const table of CORE_BACKUP_TABLES) {
    if (failed.has(table)) {
      problems.push(`core table ${table} failed to dump`);
      continue;
    }
    if (skipped.has(table)) {
      problems.push(`core table ${table} was skipped by the strategy registry`);
      continue;
    }
    const summary = byName.get(table);
    if (!summary) {
      problems.push(`core table ${table} missing from backup manifest`);
      continue;
    }
    if (summary.error) {
      problems.push(`core table ${table} errored: ${summary.error}`);
      continue;
    }
    if (
      (NON_EMPTY_CORE_TABLES as readonly string[]).includes(table) &&
      summary.rows <= 0
    ) {
      problems.push(`core table ${table} dumped 0 rows`);
    }
  }

  return problems;
}
