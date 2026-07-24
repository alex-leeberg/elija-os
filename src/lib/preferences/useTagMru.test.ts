import { describe, expect, it } from "vitest";
import { orderByMru } from "./useTagMru";

describe("orderByMru", () => {
  it("returns ids in original order when MRU is empty", () => {
    expect(orderByMru(["a", "b", "c"], {})).toEqual(["a", "b", "c"]);
  });

  it("places bumped ids before un-bumped ids, most recent first", () => {
    const mru = { b: 100, c: 200 };
    expect(orderByMru(["a", "b", "c", "d"], mru)).toEqual(["c", "b", "a", "d"]);
  });

  it("preserves original order among ties", () => {
    const mru = { a: 100, b: 100 };
    expect(orderByMru(["b", "a", "c"], mru)).toEqual(["b", "a", "c"]);
  });

  it("deduplicates", () => {
    expect(orderByMru(["a", "a", "b"], {})).toEqual(["a", "b"]);
  });

  it("treats missing entries as -Infinity (after bumped ids)", () => {
    const mru = { z: 1 };
    expect(orderByMru(["a", "z", "b"], mru)).toEqual(["z", "a", "b"]);
  });
});
