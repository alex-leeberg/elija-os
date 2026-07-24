/**
 * Phase 3 + Custom metrics — filterDays.
 *
 * Pure helper: given a `DayRow`-shaped record and the user's active tags +
 * deep-filter conditions, decide whether the day MATCHES (yellow highlight).
 *
 * Semantics: AND across all active filters. A boolean tag matches when its
 * flag is true; a numeric tag matches when the day has a value AND (if a
 * condition is set) the value satisfies the operator. Concept tags match
 * when present in `dominantTags`.
 *
 * Numeric lookup tiers:
 *   - Tier A: `moodAvg` / `sleepAvg` columns from `day_index`.
 *   - Tier B: `metricAverages[key]` populated server-side from
 *     `health_observations` for weight, height, heart_rate, sleep_score.
 *   - Tier C: presence only (no operator support). Match iff the day has at
 *     least one observation for that metric — exposed via
 *     `metricPresence[key]`.
 */
import type { ActiveCondition, FilterOp } from "./tagRegistry";
import { SYNTHETIC_TAGS, NUMERIC_TAGS, TIER_B_METRIC_KEYS } from "./tagRegistry";

export type FilterableDay = {
  dayDate: string;
  moodAvg: number | null;
  sleepAvg: number | null;
  eventCount: number;
  documentCount: number;
  plannerCount: number;
  hasMeltdown: boolean;
  hasClinic: boolean;
  hasHoliday: boolean;
  hasDocument: boolean;
  hasMedical: boolean;
  dominantTags: string[];
  /** Tier B — per-day averages computed server-side. Optional for backward
   *  compatibility with older fixtures and tests. */
  metricAverages?: Record<string, number>;
  /** Tier C — set of metric keys with at least one observation that day.
   *  Optional; absence means "unknown / no data". */
  metricPresence?: string[];
};

const SYNTHETIC_IDS = new Set(SYNTHETIC_TAGS.map((t) => t.id));
const NUMERIC_IDS = new Set(NUMERIC_TAGS.map((t) => t.id));

function booleanMatches(day: FilterableDay, tagId: string): boolean {
  switch (tagId) {
    case "meltdown":
      return day.hasMeltdown;
    case "clinic":
      return day.hasClinic;
    case "holiday":
      return day.hasHoliday;
    case "document":
      return day.hasDocument || day.documentCount > 0;
    case "medical":
      return day.hasMedical;
    case "planner":
      return day.plannerCount > 0;
    default:
      return false;
  }
}

function numericValue(day: FilterableDay, tagId: string): number | null {
  if (tagId === "mood") return day.moodAvg;
  if (tagId === "sleep") return day.sleepAvg;
  if (TIER_B_METRIC_KEYS.has(tagId)) {
    const v = day.metricAverages?.[tagId];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  }
  return null;
}


export function compareOp(value: number, op: FilterOp, threshold: number): boolean {
  switch (op) {
    case "gte":
      return value >= threshold;
    case "lte":
      return value <= threshold;
    case "gt":
      return value > threshold;
    case "lt":
      return value < threshold;
    case "eq":
      return value === threshold;
  }
}

export function dayMatches(
  day: FilterableDay,
  activeTags: string[],
  conditions: ActiveCondition[],
): boolean {
  if (activeTags.length === 0 && conditions.length === 0) return true;

  const conditionByTag = new Map<string, ActiveCondition>();
  for (const c of conditions) conditionByTag.set(c.tagId, c);

  for (const tagId of activeTags) {
    if (SYNTHETIC_IDS.has(tagId)) {
      if (!booleanMatches(day, tagId)) return false;
      continue;
    }
    if (NUMERIC_IDS.has(tagId) || TIER_B_METRIC_KEYS.has(tagId)) {
      const v = numericValue(day, tagId);
      if (v == null) return false;
      const cond = conditionByTag.get(tagId);
      if (cond && !compareOp(v, cond.op, cond.value)) return false;
      continue;
    }
    // Tier C — presence only.
    if (day.metricPresence && day.metricPresence.includes(tagId)) continue;
    // Concept tag.
    if (day.dominantTags.includes(tagId)) continue;
    return false;
  }

  // Conditions on tags that aren't in `activeTags` (e.g. deep-filtered metric
  // without being an active chip) still narrow the result.
  for (const c of conditions) {
    if (activeTags.includes(c.tagId)) continue;
    const v = numericValue(day, c.tagId);
    if (v == null) return false;
    if (!compareOp(v, c.op, c.value)) return false;
  }

  return true;
}

export function filterMatchedIsoSet(
  days: FilterableDay[],
  activeTags: string[],
  conditions: ActiveCondition[],
): Set<string> {
  const out = new Set<string>();
  if (activeTags.length === 0 && conditions.length === 0) return out;
  for (const d of days) {
    if (dayMatches(d, activeTags, conditions)) out.add(d.dayDate);
  }
  return out;
}
