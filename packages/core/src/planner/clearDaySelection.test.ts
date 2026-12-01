import { describe, expect, it } from "vitest";

import { selectClearDayRows } from "./clearDaySelection";

const rows = [
  { id: "cal", source: "calendar" },
  { id: "done", source: "manual", completedAt: "2026-09-03T07:00:00Z" },
  { id: "open", source: "manual" },
  { id: "sub", source: "manual", parentItemId: "open", completedAt: "2026-09-03T08:00:00Z" },
];

describe("selectClearDayRows", () => {
  it("protects calendar rows and today's completed rows by default", () => {
    const sel = selectClearDayRows(rows, "today");
    expect(sel.sacredIds.sort()).toEqual(["cal", "done", "sub"]);
    expect(sel.deleteIds).toEqual(["open"]);
    // "sub" survives while its parent goes away → detach first.
    expect(sel.orphanIds).toEqual(["sub"]);
  });

  it("does not protect completed rows on a future day", () => {
    const sel = selectClearDayRows(rows, "future");
    expect(sel.sacredIds).toEqual(["cal"]);
    expect(sel.deleteIds.sort()).toEqual(["done", "open", "sub"]);
    expect(sel.orphanIds).toEqual([]);
  });

  it("purge keeps only calendar rows — 'empty' means empty", () => {
    const sel = selectClearDayRows(rows, "today", "purge");
    expect(sel.sacredIds).toEqual(["cal"]);
    expect(sel.deleteIds.sort()).toEqual(["done", "open", "sub"]);
    expect(sel.orphanIds).toEqual([]);
  });
});
