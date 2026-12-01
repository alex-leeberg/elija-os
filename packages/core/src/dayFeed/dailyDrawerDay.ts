/**
 * A parent tapping "day view" must always get the day feed — even when the
 * day index has no row for that date. The feed loads its own content; the
 * snapshot fields only pin the frozen symbol set and energy closing value.
 */
export type DaySnapshotRow = {
  dayDate: string;
  dominantSymbolSetId: string | null;
  energySnapshot: unknown | null;
};

export function resolveDailyDrawerDay<T extends DaySnapshotRow>(
  dayDate: string,
  days: readonly T[] | null | undefined,
): DaySnapshotRow {
  const hit = (days ?? []).find((day) => day.dayDate === dayDate);
  if (hit) return hit;
  return { dayDate, dominantSymbolSetId: null, energySnapshot: null };
}
