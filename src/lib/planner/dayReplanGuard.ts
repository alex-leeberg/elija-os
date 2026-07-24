/**
 * Wave 2 shim — the real implementation lives in `@elija-os/core/planner/dayReplanGuard`.
 * Kept at this path so existing imports (`@/lib/planner/dayReplanGuard`) and
 * the co-located test remain stable across the tenant/kernel split.
 */
export {
  applyTemplateSafe,
  projectTemplateToNow,
  shiftItems,
  splitDayAtNow,
} from "@elija-os/core/planner/dayReplanGuard";
export type { ScheduledItem } from "@elija-os/core/planner/dayReplanGuard";
