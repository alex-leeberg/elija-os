/**
 * Backup pagination strategy registry.
 *
 * Pure, side-effect-free resolver mapping a `public.<table>` name to the
 * pagination shape the backup engine should use. Static registry on purpose:
 *
 *   - Runtime `information_schema` reflection adds latency, a failure mode
 *     (RPC permissions) and surface area for no real win — the schema is
 *     known and stable, and the `migration_audit` baseline catches drift.
 *   - 70/74 public tables are uniform single-column `uuid id` PKs, so the
 *     default covers everything except the four documented edge cases.
 *
 * If you add a new public table:
 *   - With a single-column `id` PK → nothing to do, default applies.
 *   - With a composite PK or no PK → add an explicit override below and
 *     reflect it in `scripts/restore-from-r2.ts` (onConflict / skip).
 *
 * See docs/DISASTER_RECOVERY.md §10.0 for the snapshot-consistency caveat.
 */

export type Strategy =
  | { kind: "keyset"; column: string }
  | { kind: "full"; maxRows: number }
  | { kind: "skip"; reason: string };

const DEFAULT_STRATEGY: Strategy = { kind: "keyset", column: "id" };

const STRATEGY: Readonly<Record<string, Strategy>> = Object.freeze({
  // Derived rollups — regenerated automatically by rollup_health_daily()
  // and the refresh_day_index() trigger chain whenever the source
  // health_observations rows are reloaded. Skipping here keeps the backup
  // smaller and removes the composite-PK keyset edge case.
  health_observations_minute: {
    kind: "skip",
    reason: "rebuilt by rollup_health_daily() from health_observations",
  },
  health_observations_daily: {
    kind: "skip",
    reason: "rebuilt by rollup_health_daily() from health_observations",
  },

  // Text PK (email) — dev-only seed table; trivial keyset on text.
  dev_test_credentials: { kind: "keyset", column: "email" },

  // No PK; tiny ephemeral table (one row per family/channel/day, auto-pruned).
  // Guard rail in the engine throws if the row count ever escapes that
  // invariant so we don't silently OOM.
  daily_reminder_state: { kind: "full", maxRows: 5000 },
});

export function resolveStrategy(table: string): Strategy {
  return STRATEGY[table] ?? DEFAULT_STRATEGY;
}

/** For tests / introspection only. */
export const _STRATEGY = STRATEGY;
export const _DEFAULT_STRATEGY = DEFAULT_STRATEGY;
