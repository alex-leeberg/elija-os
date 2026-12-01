/**
 * talkProEdit — the optimistic edits of Talker Pro (kid Pro mode and Plan →
 * Talker). Pure: the screen applies them instantly, the server confirms later.
 *
 *   - the eight main AREAS keep their fixed places: they can only be hidden,
 *   - inside one area every tile can be moved anywhere; a reorder writes the
 *     complete order of THAT area and never touches another area,
 *   - hiding keeps the stored position, so showing again puts the tile back.
 */
import type { TalkSlotPref } from "./talkSlotPrefs";

export type TalkPrefMap = Record<string, TalkSlotPref>;

/** Main area keys (`area.<id>`) can never be reordered. */
export function isMainAreaKey(slotKey: string): boolean {
  return slotKey.startsWith("area.");
}

export function toggleHiddenPref(prefs: TalkPrefMap, slotKey: string, hidden: boolean): TalkPrefMap {
  const current = prefs[slotKey];
  return {
    ...prefs,
    [slotKey]: { ...current, isHidden: hidden, sortIndex: current?.sortIndex ?? null },
  };
}

/** Move `from` to the position of `to` inside one area's full key list. */
export function moveKeyTo(keys: readonly string[], from: string, to: string): string[] {
  const list = [...keys];
  const a = list.indexOf(from);
  const b = list.indexOf(to);
  if (a < 0 || b < 0 || a === b) return list;
  list.splice(a, 1);
  list.splice(b, 0, from);
  return list;
}

/** Write a gap-free order for exactly these keys; everything else stays. */
export function reorderAreaPrefs(prefs: TalkPrefMap, orderedKeys: readonly string[]): TalkPrefMap {
  if (orderedKeys.some(isMainAreaKey)) return prefs;
  const next = { ...prefs };
  orderedKeys.forEach((key, index) => {
    const current = next[key];
    next[key] = { ...current, isHidden: current?.isHidden === true, sortIndex: index };
  });
  return next;
}

/** In Pro the hidden tiles stay visible (faded); outside Pro they are gone. */
export function visibleForMode<T>(
  tiles: readonly T[],
  prefs: TalkPrefMap,
  keyOf: (tile: T) => string,
  proMode: boolean,
): T[] {
  return proMode ? [...tiles] : tiles.filter((tile) => prefs[keyOf(tile)]?.isHidden !== true);
}

/* ------------------------------------------------------------------ */
/* "Ich möchte …" (area `wish`): tiles are built from Flow activities,  */
/* so each activity and each category gets its own stable place key and  */
/* rides the same hide/order table as every other talker tile.           */
/* ------------------------------------------------------------------ */

function slugPart(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Place key of one activity inside "Ich möchte …". */
export function wishSlotKey(conceptId: string): string {
  return `talk.wish.${slugPart(conceptId) || "x"}`;
}

/** Place key of one activity category inside "Ich möchte …". */
export function wishTagSlotKey(tag: string): string {
  return `talk.wish.tag.${slugPart(tag) || "x"}`;
}

/**
 * Order tiles by the family's stored positions; outside Pro hidden tiles are
 * dropped, in Pro they stay (faded) so they can be shown again.
 */
export function orderForMode<T>(
  tiles: readonly T[],
  prefs: TalkPrefMap,
  keyOf: (tile: T) => string,
  proMode: boolean,
): T[] {
  return tiles
    .map((tile, index) => ({ tile, index, pref: prefs[keyOf(tile)] }))
    .filter((entry) => proMode || entry.pref?.isHidden !== true)
    .sort((a, b) => {
      const av = typeof a.pref?.sortIndex === "number" ? a.pref.sortIndex : 10_000 + a.index;
      const bv = typeof b.pref?.sortIndex === "number" ? b.pref.sortIndex : 10_000 + b.index;
      return av - bv || a.index - b.index;
    })
    .map((entry) => entry.tile);
}
