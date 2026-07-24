/**
 * v4 — AI cron idempotency tags.
 *
 * Pure module — no DB access. Every mutating AI cron tags the rows it
 * inserts with a stable `metadata.origin` string. Before inserting a new
 * batch, the cron deletes its own previous, un-started, unlocked rows for
 * the same plan_date so back-to-back cron ticks don't pile up duplicates.
 *
 * Origin tag format:
 *
 *    ai:<cronName>:<planDate>
 *
 * Examples:
 *    ai:rolling-horizon:2026-05-22
 *    ai:proactive-prep:2026-05-22
 *    ai:adaptive-replanning:2026-05-22
 *
 * Idempotency SQL (callers compose this against `planned_day_items`):
 *
 *    DELETE FROM planned_day_items
 *    WHERE planned_day_id = $1
 *      AND metadata->>'origin' LIKE 'ai:<cronName>:%'
 *      AND status = 'later'
 *      AND is_locked = false
 *      AND is_deleted = false;
 *
 * The `status='later'` clause guarantees we never delete an item the kid has
 * already started ('active') or finished ('completed') — that would violate
 * the past-frozen invariant. `is_locked=false` guards parent-locked rows.
 */

/** Stable cron names recognised by the idempotency layer. */
export type AiCronName =
  | "rolling-horizon"
  | "proactive-prep"
  | "adaptive-replanning"
  | "executive-scaffold"
  | "sleep-guardian"
  | "special-interest-infusion";

const PLAN_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function buildOriginTag(cronName: AiCronName, planDate: string): string {
  if (!PLAN_DATE_RE.test(planDate)) {
    throw new Error(`buildOriginTag: invalid planDate "${planDate}" (expected YYYY-MM-DD)`);
  }
  return `ai:${cronName}:${planDate}`;
}

export function buildOriginPrefix(cronName: AiCronName): string {
  return `ai:${cronName}:`;
}

/**
 * Read `metadata.origin` from a Supabase row and check whether it was
 * produced by `cronName`. Tolerates `null` metadata and arbitrary shapes.
 */
export function matchesOrigin(metadata: unknown, cronName: AiCronName): boolean {
  if (!metadata || typeof metadata !== "object") return false;
  const origin = (metadata as { origin?: unknown }).origin;
  return typeof origin === "string" && origin.startsWith(buildOriginPrefix(cronName));
}

/**
 * Convenience: parse the cron name and plan date back out of a tag.
 * Returns `null` if the tag is malformed (lets callers fail open / log).
 */
export function parseOriginTag(
  tag: string,
): { cronName: string; planDate: string } | null {
  const parts = tag.split(":");
  if (parts.length !== 3 || parts[0] !== "ai") return null;
  const [, cronName, planDate] = parts;
  if (!cronName || !PLAN_DATE_RE.test(planDate)) return null;
  return { cronName, planDate };
}
