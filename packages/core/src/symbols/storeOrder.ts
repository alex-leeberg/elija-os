/**
 * storeOrder — Theme Store catalog ordering.
 *
 * The active theme is always pinned to the very top (it is what the child sees
 * right now), then curated Official sets, then Community, then Private. Within a
 * tier, sets are sorted by name so the list is stable between renders.
 *
 * Pure comparator so the ordering is unit-tested and shared by every view.
 */

export type OrderableStoreSet = {
  name: string;
  visibility: "official" | "community" | "private";
  isActive?: boolean;
};

const TIER_RANK: Record<OrderableStoreSet["visibility"], number> = {
  official: 0,
  community: 1,
  private: 2,
};

export function compareStoreSets(
  a: OrderableStoreSet,
  b: OrderableStoreSet,
  locale = "de",
): number {
  const activeDelta = Number(Boolean(b.isActive)) - Number(Boolean(a.isActive));
  if (activeDelta !== 0) return activeDelta;
  const tierDelta = TIER_RANK[a.visibility] - TIER_RANK[b.visibility];
  if (tierDelta !== 0) return tierDelta;
  return a.name.localeCompare(b.name, locale, { sensitivity: "base" });
}

export function sortStoreSets<T extends OrderableStoreSet>(sets: T[], locale = "de"): T[] {
  return [...sets].sort((a, b) => compareStoreSets(a, b, locale));
}
