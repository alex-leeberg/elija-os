import { describe, expect, it } from "vitest";

import { stableDailySelection } from "./stableDailySelection";

describe("stableDailySelection", () => {
  const items = Array.from({ length: 14 }, (_, index) => ({ slug: `item-${index}` }));

  it("is deterministic, capped, and duplicate-free", () => {
    const first = stableDailySelection(items, (item) => item.slug, "2026-09-16");
    const second = stableDailySelection(items, (item) => item.slug, "2026-09-16");
    expect(first).toEqual(second);
    expect(first).toHaveLength(10);
    expect(new Set(first.map((item) => item.slug)).size).toBe(10);
  });

  it("returns every item when fewer than the limit exist", () => {
    expect(stableDailySelection(items.slice(0, 3), (item) => item.slug, "2026-09-16")).toHaveLength(3);
  });
});