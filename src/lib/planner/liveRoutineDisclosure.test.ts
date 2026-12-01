import { describe, expect, it } from "vitest";

import {
  CLOSED_LIVE_ROUTINE_DISCLOSURE,
  collapseLiveRoutine,
  isLiveRoutineExpanded,
  openLiveRoutine,
  updateLiveRoutineAnchor,
} from "./liveRoutineDisclosure";

describe("live routine disclosure", () => {
  it("keeps a manually opened routine stable until it is explicitly collapsed", () => {
    const opened = openLiveRoutine(CLOSED_LIVE_ROUTINE_DISCLOSURE, "evening");
    expect(isLiveRoutineExpanded(opened, "evening")).toBe(true);
    expect(isLiveRoutineExpanded(opened, "morning")).toBe(false);
    expect(collapseLiveRoutine(opened, "morning")).toBe(opened);
    expect(isLiveRoutineExpanded(collapseLiveRoutine(opened, "evening"), "evening")).toBe(false);
  });

  it("opens a routine once when it becomes Now and respects a manual close", () => {
    const auto = updateLiveRoutineAnchor(CLOSED_LIVE_ROUTINE_DISCLOSURE, "evening", true);
    expect(auto.mode).toBe("auto");
    const dismissed = collapseLiveRoutine(auto, "evening");
    expect(updateLiveRoutineAnchor(dismissed, "evening", true)).toBe(dismissed);
  });

  it("resets the disclosure only when the real Now anchor changes", () => {
    const selected = openLiveRoutine(CLOSED_LIVE_ROUTINE_DISCLOSURE, "later");
    const next = updateLiveRoutineAnchor(selected, "current", false);
    expect(next).toEqual({ mode: "closed", routineId: null, anchorId: "current" });
    expect(updateLiveRoutineAnchor(next, "next-routine", true)).toEqual({
      mode: "auto",
      routineId: "next-routine",
      anchorId: "next-routine",
    });
  });
});
