/**
 * goalFanout — pure rules that decide HOW MUCH telemetry a cron tick writes.
 *
 * History: a database trigger seeds ~26 `agent_goals` rows into every new
 * `families` row. Automated test tenants inherited live cron goals, and one
 * cron tick wrote one `agent_goal_runs` row per tenant. That amplified into
 * millions of writes and saturated the database.
 *
 * The first fix filtered synthetic tenants and suppressed telemetry above 25
 * tenants — which would have silently blinded observability at 100 real
 * families. This version is O(1) instead:
 *
 *   1. Only operational (real) tenants are considered at all.
 *   2. A SUCCESSFUL tick writes exactly ONE aggregate run row, whatever the
 *      tenant count.
 *   3. A FAILED tick additionally writes one row per affected tenant, so real
 *      incidents stay diagnosable — bounded by {@link GOAL_FANOUT_CEILING}.
 *   4. The ceiling is a sanity bound on per-tenant failure detail only. It
 *      NEVER suppresses the aggregate row, so the watchdog can always see the
 *      tick happened.
 */

export type GoalFanoutRow = { id: string; family_id: string };

/**
 * Above this many tenants we stop writing per-tenant failure rows and rely on
 * the aggregate row plus the `agent_goals` rollup instead. Purely a write-volume
 * guard — observability is never lost.
 */
export const GOAL_FANOUT_CEILING = 25;

export type GoalFanoutPlan<T extends GoalFanoutRow> = {
  /** Operational goal rows for this slug (used for the `agent_goals` rollup). */
  rows: T[];
  /** Number of operational tenants this tick covers. */
  tenantCount: number;
  /** The single row the aggregate telemetry entry is anchored to. */
  anchor: T | null;
  /** Rows dropped because their tenant is synthetic (demo/sandbox/test). */
  skippedSynthetic: number;
  /**
   * True when the tenant count exceeds the ceiling: per-tenant failure detail
   * is omitted. The aggregate row is still written.
   */
  ceilingExceeded: boolean;
};

/**
 * Builds the telemetry plan for one slug.
 *
 * `operationalFamilyIds` is the authoritative allowlist coming from
 * `public.operational_family_ids()`. An empty allowlist means "nothing is
 * operational" and yields no telemetry — deliberately fail-closed, because
 * writing telemetry is never worth an outage.
 */
export function planGoalFanout<T extends GoalFanoutRow>(
  rows: readonly T[],
  operationalFamilyIds: ReadonlySet<string>,
  ceiling: number = GOAL_FANOUT_CEILING,
): GoalFanoutPlan<T> {
  const kept = rows.filter((r) => operationalFamilyIds.has(r.family_id));
  const tenantCount = new Set(kept.map((r) => r.family_id)).size;
  return {
    rows: kept,
    tenantCount,
    anchor: kept[0] ?? null,
    skippedSynthetic: rows.length - kept.length,
    ceilingExceeded: tenantCount > ceiling,
  };
}

/**
 * The goal rows that get their own per-tenant run row on failure.
 * Success paths never call this — they write only the aggregate row.
 */
export function failureDetailRows<T extends GoalFanoutRow>(plan: GoalFanoutPlan<T>): T[] {
  return plan.ceilingExceeded ? [] : plan.rows;
}

/**
 * How many `agent_goal_runs` rows a tick writes. Kept as an explicit function
 * so the O(1) property is asserted by tests rather than assumed.
 */
export function expectedRunRowCount<T extends GoalFanoutRow>(
  plan: GoalFanoutPlan<T>,
  failed: boolean,
): number {
  if (!plan.anchor) return 0;
  return 1 + (failed ? failureDetailRows(plan).length : 0);
}
