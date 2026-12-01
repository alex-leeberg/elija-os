import { describe, expect, it } from "vitest";

import { pickDiverseSetPreviews, type PreviewSet } from "./diversePreviews";

function set(id: string, urls: (string | null)[], extra: Partial<PreviewSet> = {}): PreviewSet {
  return {
    id,
    name: `Set ${id}`,
    updatedAt: "2026-01-01T00:00:00Z",
    previewAssets: urls.map((url, i) => ({
      id: `${id}-${i}`,
      conceptId: `c-${id}-${i}`,
      label: `Concept ${id}${i}`,
      signedUrl: url,
    })),
    ...extra,
  };
}

describe("pickDiverseSetPreviews", () => {
  it("returns nothing without sets", () => {
    expect(pickDiverseSetPreviews([])).toEqual([]);
    expect(pickDiverseSetPreviews(null)).toEqual([]);
  });

  it("takes one tile per set before reusing a set", () => {
    const tiles = pickDiverseSetPreviews([
      set("a", ["a0", "a1", "a2", "a3"]),
      set("b", ["b0", "b1"]),
      set("c", ["c0"]),
      set("d", ["d0"]),
    ]);
    expect(tiles.map((tile) => tile.url)).toEqual(["a0", "b0", "c0", "d0"]);
    expect(new Set(tiles.map((tile) => tile.setId)).size).toBe(4);
  });

  it("leads with the active set, then official/system, then recency", () => {
    const tiles = pickDiverseSetPreviews(
      [
        set("old", ["old0"], { updatedAt: "2025-01-01T00:00:00Z" }),
        set("new", ["new0"], { updatedAt: "2026-05-01T00:00:00Z" }),
        set("off", ["off0"], { visibility: "official" }),
        set("act", ["act0"], { isActive: true }),
      ],
      4,
    );
    expect(tiles.map((tile) => tile.url)).toEqual(["act0", "off0", "new0", "old0"]);
  });

  it("tops up round-robin when there are too few sets", () => {
    const tiles = pickDiverseSetPreviews([set("a", ["a0", "a1", "a2"]), set("b", ["b0", "b1"])], 4);
    expect(tiles.map((tile) => tile.url)).toEqual(["a0", "b0", "a1", "b1"]);
  });

  it("skips missing urls and de-duplicates shared artwork", () => {
    const tiles = pickDiverseSetPreviews(
      [set("a", [null, "shared"]), set("b", ["shared"]), set("c", ["c0"])],
      4,
    );
    expect(tiles.map((tile) => tile.url)).toEqual(["shared", "c0"]);
  });

  it("never exceeds the limit", () => {
    const tiles = pickDiverseSetPreviews([set("a", ["a0", "a1", "a2", "a3"])], 2);
    expect(tiles).toHaveLength(2);
  });
});
