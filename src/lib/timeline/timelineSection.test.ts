import { describe, expect, it } from "vitest";
import { sectionStarts, timelineSection } from "./timelineSection";

describe("timelineSection", () => {
  it("keeps today between future and past", () => {
    expect(timelineSection("2026-09-16", "2026-09-15")).toBe("future");
    expect(timelineSection("2026-09-15", "2026-09-15")).toBe("present");
    expect(timelineSection("2026-09-14", "2026-09-15")).toBe("past");
  });

  it("marks every descending section exactly once", () => {
    const rows = sectionStarts(
      ["2026-09-17", "2026-09-16", "2026-09-15", "2026-09-14"].map((dayDate) => ({ dayDate })),
      "2026-09-15",
    );
    expect(rows.filter((row) => row.startsSection).map((row) => row.section)).toEqual([
      "future",
      "present",
      "past",
    ]);
  });
});