/**
 * clonePolicy.ts — tables that must NEVER be copied when duplicating a curated
 * tenant into a customer tenant.
 *
 * The snapshot manifest is an allowlist, so these tables are already excluded
 * today. This is the second lock: adding a table to `SNAPSHOT_TABLES` for
 * export/demo purposes must not silently start shipping the founder's
 * credentials, calendar sync state, or medical records into every new
 * customer's family.
 */

export const CLONE_FORBIDDEN_TABLES: readonly string[] = [
  // External credentials / integration state (founder-owned).
  "family_settings",
  "drive_ingest_log",
  "agent_runtime_config",
  "app_user_connections",
  "web_push_subscriptions",
  "device_sessions",
  "elija_devices",
  "parent_phone_links",
  "device_location_pings",
  // Identity & access.
  "profiles",
  "user_roles",
  "family_invites",
  "families",
  "dev_test_credentials",
  // Money.
  "billing_customers",
  "wallet_ledger",
  "stripe_events",
  // Personal / medical history.
  "child_profiles",
  "caregiver_profiles",
  "documents_registry",
  "health_observations",
  "health_observations_daily",
  "health_observations_minute",
  "sleep_sessions",
  "sleep_phase_segments",
  "daily_logbook_entries",
  "daily_metric_entries",
  "nutrition_logs",
  "nutrition_log_entries",
  "memory_chunks",
  "memory_sync_state",
  "agent_thoughts",
  "unified_messages",
  "sms_messages",
  "social_contacts",
  "social_interactions",
  "life_events",
  "audit_events",
  // Background automation — cloning these multiplies cron telemetry writes
  // across every throwaway tenant and saturates the database.
  "agent_goals",
  "agent_goal_runs",
  "agent_goal_alerts",
  "agent_rca_attempts",
];


export function isCloneForbiddenTable(table: string): boolean {
  return CLONE_FORBIDDEN_TABLES.includes(table);
}

/**
 * Returns the offending tables when a clone plan touches anything forbidden.
 * Callers should throw — a leaking clone is worse than a failed one.
 */
export function findForbiddenCloneTables(tables: readonly string[]): string[] {
  return tables.filter(isCloneForbiddenTable);
}
