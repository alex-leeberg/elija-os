import { describe, expect, it } from "vitest";

import { autoLogTileCount, visibleAutoLogTiles, withHiddenAutoLogTiles } from "./autoLogTiles";

describe("visibleAutoLogTiles — the family decides, not a cap", () => {
  it("shows all twelve visible tiles, not eight", () => {
    const tiles = Array.from({ length: 12 }, (_, i) => `t${i}`);
    expect(visibleAutoLogTiles(tiles)).toHaveLength(12);
  });
});

describe("withHiddenAutoLogTiles — parents' Alle anzeigen", () => {
  it("adds hidden tiles behind the visible ones, marked", () => {
    const out = withHiddenAutoLogTiles([{ k: "a" }], [{ k: "b" }]);
    expect(out).toEqual([{ k: "a", hidden: false }, { k: "b", hidden: true }]);
  });
});

describe("autoLogTileCount", () => {
  it("counts only the real answers", () => {
    expect(autoLogTileCount(4)).toBe(4);
    expect(autoLogTileCount(0)).toBe(1);
  });
});
