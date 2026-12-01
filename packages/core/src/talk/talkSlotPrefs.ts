/**
 * talkSlotPrefs — which talker tiles a family shows, and in which order.
 *
 * The eight AREAS never move: that is the motor foundation of the board. Inside
 * an area a family may hide a tile ("Elia does not want to see that food right
 * now") and may reorder the remaining ones. Nothing is deleted by hiding: the
 * picture, the sentence and the recording stay, and a hidden food still counts
 * in the food diary.
 *
 * Resolution order is the same as for pictures and wordings:
 *   1. the family's own row,
 *   2. the founder standard (`familyId === null`),
 *   3. no preference at all — the derived order, exactly as today.
 */

/**
 * No cap: the family decides only by showing / hiding. Kept as a named
 * constant so callers can still ask for an explicit limit.
 */
export const TALK_SLOT_MAX = Number.POSITIVE_INFINITY;

export type TalkSlotPrefRow = {
  familyId: string | null;
  slotKey: string;
  isHidden: boolean;
  sortIndex: number | null;
  /**
   * Signed energy points this sentence books when the child taps it.
   * `null` = no own setting (the shipped default applies), `0` = books nothing.
   */
  energyPoints?: number | null;
  /** Offered in the night talker; `null` = shipped default. */
  nightAvailable?: boolean | null;
  /** Area rows only: parents chose small tiles for this category; `null` = default (large). */
  compactTiles?: boolean | null;
  tileLabels?: Record<string, string>;
};

export type TalkSlotPref = {
  isHidden: boolean;
  sortIndex: number | null;
  energyPoints?: number | null;
  nightAvailable?: boolean | null;
  compactTiles?: boolean | null;
  tileLabels?: Record<string, string>;
};

/**
 * Family beats standard — but FIELD BY FIELD: a family row that only hides a
 * tile must not erase the founder's energy value for that place.
 */
export function resolveSlotPrefs(
  rows: readonly TalkSlotPrefRow[],
  familyId: string | null,
): Map<string, TalkSlotPref> {
  const standard = new Map<string, TalkSlotPref>();
  const family = new Map<string, TalkSlotPref>();
  for (const row of rows) {
    if (!row.slotKey) continue;
    const pref: TalkSlotPref = {
      isHidden: row.isHidden === true,
      sortIndex: typeof row.sortIndex === "number" ? row.sortIndex : null,
      energyPoints: typeof row.energyPoints === "number" ? row.energyPoints : null,
      ...(typeof row.nightAvailable === "boolean" ? { nightAvailable: row.nightAvailable } : {}),
      ...(typeof row.compactTiles === "boolean" ? { compactTiles: row.compactTiles } : {}),
      ...(row.tileLabels ? { tileLabels: row.tileLabels } : {}),
    };
    if (row.familyId === null) standard.set(row.slotKey, pref);
    else if (familyId !== null && row.familyId === familyId) family.set(row.slotKey, pref);
  }
  const out = new Map(standard);
  for (const [key, pref] of family) {
    const base = standard.get(key);
    out.set(key, {
      isHidden: pref.isHidden,
      sortIndex: pref.sortIndex ?? base?.sortIndex ?? null,
      energyPoints: pref.energyPoints ?? base?.energyPoints ?? null,
      ...(base?.tileLabels || pref.tileLabels ? { tileLabels: { ...base?.tileLabels, ...pref.tileLabels } } : {}),
      ...((pref.nightAvailable ?? base?.nightAvailable) != null
        ? { nightAvailable: pref.nightAvailable ?? base?.nightAvailable }
        : {}),
      ...((pref.compactTiles ?? base?.compactTiles) != null
        ? { compactTiles: pref.compactTiles ?? base?.compactTiles }
        : {}),
    });
  }
  return out;
}

/**
 * What one sentence books today: the family's own value, else the founder
 * standard, else the shipped default. `0` means "books nothing" and is a real
 * decision, not a missing value.
 */
export function resolveTalkEnergyPoints(
  prefs: Map<string, TalkSlotPref>,
  slotKey: string,
  shippedDefault: number,
): number {
  const own = prefs.get(slotKey)?.energyPoints;
  return typeof own === "number" ? own : shippedDefault;
}


function orderValue(pref: TalkSlotPref | undefined, index: number): number {
  // Tiles without an own position keep the derived order, behind sorted ones.
  return pref && typeof pref.sortIndex === "number" ? pref.sortIndex : 1000 + index;
}

/**
 * Hide, sort, cap — deterministic: same input, same output, forever.
 * A tile the parents never touched keeps exactly the place it has today.
 */
export function applySlotPrefs<T>(
  tiles: readonly T[],
  prefs: Map<string, TalkSlotPref>,
  keyOf: (tile: T) => string,
  max: number = TALK_SLOT_MAX,
): T[] {
  return tiles
    .map((tile, index) => ({ tile, index, pref: prefs.get(keyOf(tile)) }))
    .filter((entry) => entry.pref?.isHidden !== true)
    .sort(
      (a, b) =>
        orderValue(a.pref, a.index) - orderValue(b.pref, b.index) || a.index - b.index,
    )
    .slice(0, Math.max(0, max))
    .map((entry) => entry.tile);
}

/** The tiles the child does NOT see — shown to the parents, never hidden away. */
export function hiddenSlots<T>(
  tiles: readonly T[],
  prefs: Map<string, TalkSlotPref>,
  keyOf: (tile: T) => string,
): T[] {
  return tiles.filter((tile) => prefs.get(keyOf(tile))?.isHidden === true);
}

/**
 * Move one tile one place up or down. Returns the full new order, so the server
 * writes a complete, gap-free list instead of guessing indices.
 */
export function moveSlot(
  keys: readonly string[],
  slotKey: string,
  direction: -1 | 1,
): string[] {
  const list = [...keys];
  const from = list.indexOf(slotKey);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const moved = list[from] as string;
  list.splice(from, 1);
  list.splice(to, 0, moved);
  return list;
}
