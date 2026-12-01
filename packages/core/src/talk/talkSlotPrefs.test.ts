import { describe, expect, it } from "vitest";

import {
  applySlotPrefs,
  hiddenSlots,
  moveSlot,
  resolveSlotPrefs,
  TALK_SLOT_MAX,
  resolveTalkEnergyPoints,
  type TalkSlotPrefRow,
} from "./talkSlotPrefs";

const tiles = ["a", "b", "c", "d"].map((key) => ({ key }));
const keyOf = (tile: { key: string }) => tile.key;

function prefs(rows: TalkSlotPrefRow[], familyId: string | null = "fam") {
  return resolveSlotPrefs(rows, familyId);
}

describe("resolveSlotPrefs", () => {
  it("merges tile labels field by field without leaking another family's labels", () => {
    const map = prefs([
      { familyId: null, slotKey: "a", isHidden: false, sortIndex: null, tileLabels: { de: "Ruhe", en: "Quiet" } },
      { familyId: "fam", slotKey: "a", isHidden: false, sortIndex: null, tileLabels: { de: "Pause" } },
      { familyId: "other", slotKey: "a", isHidden: false, sortIndex: null, tileLabels: { en: "Wrong" } },
    ]);
    expect(map.get("a")?.tileLabels).toEqual({ de: "Pause", en: "Quiet" });
  });
  it("keeps the founder standard when the family has no own row", () => {
    const map = prefs([{ familyId: null, slotKey: "a", isHidden: true, sortIndex: null }]);
    expect(map.get("a")?.isHidden).toBe(true);
  });

  it("lets the family override the standard", () => {
    const map = prefs([
      { familyId: null, slotKey: "a", isHidden: true, sortIndex: null },
      { familyId: "fam", slotKey: "a", isHidden: false, sortIndex: 0 },
    ]);
    expect(map.get("a")).toEqual({ isHidden: false, sortIndex: 0, energyPoints: null });
  });

  it("ignores rows of another family", () => {
    const map = prefs([{ familyId: "other", slotKey: "a", isHidden: true, sortIndex: null }]);
    expect(map.has("a")).toBe(false);
  });
});

describe("applySlotPrefs", () => {
  it("leaves untouched tiles exactly where they are", () => {
    expect(applySlotPrefs(tiles, prefs([]), keyOf).map(keyOf)).toEqual(["a", "b", "c", "d"]);
  });

  it("removes hidden tiles", () => {
    const map = prefs([{ familyId: "fam", slotKey: "b", isHidden: true, sortIndex: null }]);
    expect(applySlotPrefs(tiles, map, keyOf).map(keyOf)).toEqual(["a", "c", "d"]);
  });

  it("sorts by the family's own position and keeps the rest behind it", () => {
    const map = prefs([
      { familyId: "fam", slotKey: "d", isHidden: false, sortIndex: 0 },
      { familyId: "fam", slotKey: "c", isHidden: false, sortIndex: 1 },
    ]);
    expect(applySlotPrefs(tiles, map, keyOf).map(keyOf)).toEqual(["d", "c", "a", "b"]);
  });

  it("is stable when two tiles claim the same position", () => {
    const map = prefs([
      { familyId: "fam", slotKey: "b", isHidden: false, sortIndex: 0 },
      { familyId: "fam", slotKey: "c", isHidden: false, sortIndex: 0 },
    ]);
    expect(applySlotPrefs(tiles, map, keyOf).map(keyOf)).toEqual(["b", "c", "a", "d"]);
  });

  it("shows every visible tile — twelve stay twelve", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ key: `k${index}` }));
    expect(applySlotPrefs(many, prefs([]), keyOf)).toHaveLength(12);
    expect(TALK_SLOT_MAX).toBe(Number.POSITIVE_INFINITY);
  });

  it("lets a hidden tile free a place for the ninth one", () => {
    const many = Array.from({ length: 9 }, (_, index) => ({ key: `k${index}` }));
    const map = prefs([{ familyId: "fam", slotKey: "k0", isHidden: true, sortIndex: null }]);
    expect(applySlotPrefs(many, map, keyOf).map(keyOf)).toContain("k8");
  });
});

describe("hiddenSlots", () => {
  it("lists what the child does not see", () => {
    const map = prefs([{ familyId: "fam", slotKey: "c", isHidden: true, sortIndex: null }]);
    expect(hiddenSlots(tiles, map, keyOf).map(keyOf)).toEqual(["c"]);
  });
});

describe("moveSlot", () => {
  it("moves a tile up and down", () => {
    expect(moveSlot(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moveSlot(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
  });

  it("does nothing at the edges or for unknown keys", () => {
    expect(moveSlot(["a", "b"], "a", -1)).toEqual(["a", "b"]);
    expect(moveSlot(["a", "b"], "b", 1)).toEqual(["a", "b"]);
    expect(moveSlot(["a", "b"], "x", 1)).toEqual(["a", "b"]);
  });
});

describe("talker energy per family", () => {
  it("keeps the founder value when the family only hides a tile", () => {
    const map = resolveSlotPrefs(
      [
        { familyId: null, slotKey: "a", isHidden: false, sortIndex: 0, energyPoints: -18 },
        { familyId: "fam", slotKey: "a", isHidden: true, sortIndex: null },
      ],
      "fam",
    );
    expect(map.get("a")).toEqual({ isHidden: true, sortIndex: 0, energyPoints: -18 });
  });

  it("family value wins, and 0 means 'books nothing'", () => {
    const map = resolveSlotPrefs(
      [
        { familyId: null, slotKey: "a", isHidden: false, sortIndex: null, energyPoints: -18 },
        { familyId: "fam", slotKey: "a", isHidden: false, sortIndex: null, energyPoints: 0 },
      ],
      "fam",
    );
    expect(resolveTalkEnergyPoints(map, "a", -9)).toBe(0);
  });

  it("falls back to the shipped default when nobody set a value", () => {
    expect(resolveTalkEnergyPoints(new Map(), "a", -9)).toBe(-9);
  });
});
