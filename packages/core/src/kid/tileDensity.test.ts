import { describe, expect, it } from "vitest";

import {
  tileDensityFor,
  tileGapClass,
  tileGridClass,
  tileGridItemClass,
  tileLabelClass,
} from "./tileDensity";

describe("default talker grid (PO rule 2026-11-10)", () => {
  it("is always 2 per row on phone/tablet portrait and 4 in landscape, at any count", () => {
    for (const n of [1, 3, 5, 8, 9, 17, 30, 90]) {
      expect(tileGridClass(n)).toBe("grid-cols-2 lg:grid-cols-4");
    }
  });

  it("never renders 5 or 6 columns by default", () => {
    for (const n of [1, 5, 12, 30, 90]) {
      expect(tileGridClass(n)).not.toMatch(/grid-cols-[5-9]/);
      expect(tileGridItemClass(n, 3)).toBe("");
    }
  });

  it("keeps labels large by default even for long lists", () => {
    expect(tileDensityFor(90)).toBe("large");
    expect(tileLabelClass(90)).toContain("text-xl");
    expect(tileGapClass(90)).toBe("gap-4");
  });
});

describe("small tiles chosen by parents for one category", () => {
  it("shrinks long lists like the food area", () => {
    expect(tileDensityFor(12, true)).toBe("medium");
    expect(tileDensityFor(30, true)).toBe("compact");
    expect(tileGridClass(30, true)).toContain("md:grid-cols-6");
    expect(tileLabelClass(30, true)).toContain("text-base");
  });

  it("still keeps two columns on the phone", () => {
    for (const n of [4, 12, 30]) {
      expect(tileGridClass(n, true).split(" ")[0]).toBe("grid-cols-2");
    }
  });
});
