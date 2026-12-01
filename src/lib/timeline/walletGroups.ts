export type WalletTimelineSection = "future" | "present" | "past";

export function walletTimelineSection(dayDate: string, today: string): WalletTimelineSection {
  if (dayDate > today) return "future";
  if (dayDate === today) return "present";
  return "past";
}

export function visibleFutureDates(dates: readonly string[], expanded: boolean, limit = 2): string[] {
  return expanded ? [...dates] : dates.slice(0, limit);
}

export function mergeTimelineDays<T extends { dayDate: string }>(
  current: readonly T[],
  incoming: readonly T[],
): T[] {
  const byDate = new Map(current.map((day) => [day.dayDate, day]));
  for (const day of incoming) byDate.set(day.dayDate, day);
  return Array.from(byDate.values()).sort((a, b) => b.dayDate.localeCompare(a.dayDate));
}

export function previousHistoryWindow(oldestDate: string, days = 180) {
  const oldest = new Date(`${oldestDate}T12:00:00.000Z`);
  const to = new Date(oldest.getTime() - 86_400_000);
  const from = new Date(to.getTime() - Math.max(1, days - 1) * 86_400_000);
  return { fromDate: from.toISOString().slice(0, 10), toDate: to.toISOString().slice(0, 10) };
}

/**
 * Groups a list of rows into month buckets in the order they arrive, so the
 * history list can carry one quiet month header instead of a loud section
 * banner. `dateOf` returns the ISO day of a row; rows without one join the
 * bucket that is currently open.
 */
export function monthGroups<T>(
  rows: readonly T[],
  dateOf: (row: T) => string | null,
): { key: string; rows: T[] }[] {
  const groups: { key: string; rows: T[] }[] = [];
  for (const row of rows) {
    const iso = dateOf(row);
    const key = iso ? iso.slice(0, 7) : groups.at(-1)?.key ?? "";
    const open = groups.at(-1);
    if (open && open.key === key) open.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

/** Caps a thumbnail row so it never renders clipped: N visible plus a rest count. */
export function visualThumbs<T>(items: readonly T[], max = 6): { visible: T[]; overflow: number } {
  const limit = Math.max(1, Math.trunc(max));
  return { visible: items.slice(0, limit), overflow: Math.max(0, items.length - limit) };
}
