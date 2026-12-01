/**
 * Kid View display rules — how many upcoming activities the child sees and
 * whether min-duration timers are enforced at all.
 *
 * Pure + React-free; tested in kidViewDisplay.test.ts.
 */

/** `"all"` keeps the legacy behaviour: every remaining activity, scrollable. */
export type KidUpcomingCount = number | "all";

export const KID_UPCOMING_MIN = 0;
export const KID_UPCOMING_MAX = 10;

/** DB value (`integer | null`) → UI value. NULL / garbage ⇒ `"all"`. */
export function parseUpcomingCount(value: unknown): KidUpcomingCount {
  if (typeof value !== "number" || !Number.isFinite(value)) return "all";
  const rounded = Math.round(value);
  if (rounded < KID_UPCOMING_MIN) return "all";
  return Math.min(KID_UPCOMING_MAX, rounded);
}

/** UI value → DB value (`null` = all). */
export function serializeUpcomingCount(value: KidUpcomingCount): number | null {
  if (value === "all") return null;
  if (!Number.isFinite(value)) return null;
  return Math.max(KID_UPCOMING_MIN, Math.min(KID_UPCOMING_MAX, Math.round(value)));
}

/** All selectable options for the picker, in display order. */
export function upcomingCountOptions(): KidUpcomingCount[] {
  const numbers: KidUpcomingCount[] = [];
  for (let i = KID_UPCOMING_MIN; i <= KID_UPCOMING_MAX; i += 1) numbers.push(i);
  return [...numbers, "all"];
}

/** Trim the upcoming rail to the configured length. */
export function limitUpcoming<T>(items: T[], count: KidUpcomingCount): T[] {
  if (count === "all") return items;
  const limit = serializeUpcomingCount(count) ?? items.length;
  return items.slice(0, limit);
}

/**
 * The timer a Kid View card should actually run. With timers globally
 * disabled the planned value is preserved in the DB but ignored here, so
 * the child can always check an activity off.
 */
export function effectiveMinDurationSeconds(
  minDurationSeconds: number | null | undefined,
  timersDisabled: boolean,
): number {
  if (timersDisabled) return 0;
  const value = typeof minDurationSeconds === "number" ? minDurationSeconds : 0;
  return Number.isFinite(value) && value > 0 ? value : 0;
}
