import { describe, expect, it } from "vitest";

import { mergeTimelineDays, monthGroups, previousHistoryWindow, visibleFutureDates, visualThumbs, walletTimelineSection } from "./walletGroups";

describe("wallet timeline groups", () => {
  it("groups dates around today", () => {
    expect(walletTimelineSection("2026-09-17", "2026-09-16")).toBe("future");
    expect(walletTimelineSection("2026-09-16", "2026-09-16")).toBe("present");
    expect(walletTimelineSection("2026-09-15", "2026-09-16")).toBe("past");
  });

  it("previews two future days and expands to all", () => {
    const dates = ["1", "2", "3", "4", "5"];
    expect(visibleFutureDates(dates, false)).toEqual(["1", "2"]);
    expect(visibleFutureDates(dates, true)).toEqual(dates);
  });

  it("merges older pages without duplicate dates", () => {
    expect(mergeTimelineDays(
      [{ dayDate: "2026-09-16", value: 1 }, { dayDate: "2026-09-15", value: 1 }],
      [{ dayDate: "2026-09-15", value: 2 }, { dayDate: "2026-09-14", value: 3 }],
    )).toEqual([
      { dayDate: "2026-09-16", value: 1 },
      { dayDate: "2026-09-15", value: 2 },
      { dayDate: "2026-09-14", value: 3 },
    ]);
  });

  it("builds a non-overlapping older history window", () => {
    expect(previousHistoryWindow("2026-09-16", 3)).toEqual({
      fromDate: "2026-09-13",
      toDate: "2026-09-15",
    });
  });

  it("buckets rows by month in arrival order", () => {
    const rows = [{ d: "2026-09-16" }, { d: "2026-09-01" }, { d: "2026-08-30" }, { d: null }];
    expect(monthGroups(rows, (row) => row.d)).toEqual([
      { key: "2026-09", rows: [{ d: "2026-09-16" }, { d: "2026-09-01" }] },
      { key: "2026-08", rows: [{ d: "2026-08-30" }, { d: null }] },
    ]);
  });

  it("caps thumbnails instead of clipping them", () => {
    expect(visualThumbs([1, 2, 3, 4, 5, 6, 7, 8, 9], 6)).toEqual({
      visible: [1, 2, 3, 4, 5, 6],
      overflow: 3,
    });
    expect(visualThumbs([1, 2], 6)).toEqual({ visible: [1, 2], overflow: 0 });
  });
});