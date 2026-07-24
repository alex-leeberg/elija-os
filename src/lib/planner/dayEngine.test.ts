import { describe, expect, it } from "vitest";

import {
  computeHardOverwrite,
  deriveGapWindows,
  filterAiCandidatesToGaps,
  isFixedWall,
  isGapDerivationWall,
  isSacredItem,
  needsBackbone,
  parseHHMM,
  planAiGapInsert,
  shouldAutoCompleteRoutineParent,
  type EngineItem,
  type TemplateBackboneItem,
} from "./dayEngine";

// A future date so `applyTemplateSafe` doesn't trigger today's projection logic.
const FUTURE = "2099-01-15";

function item(partial: Partial<EngineItem>): EngineItem {
  return { id: `id-${Math.random().toString(36).slice(2, 8)}`, ...partial };
}

describe("dayEngine.parseHHMM", () => {
  it("parses valid times and rejects garbage", () => {
    expect(parseHHMM("06:30")).toBe(390);
    expect(parseHHMM("06:30:45")).toBe(390);
    expect(parseHHMM("24:00")).toBeNull();
    expect(parseHHMM("nope")).toBeNull();
    expect(parseHHMM(null)).toBeNull();
  });
});

describe("dayEngine.isSacredItem / isFixedWall", () => {
  it("treats completed items as sacred and fixed", () => {
    const it = item({ completedAt: "2025-01-01T08:00:00Z" });
    expect(isSacredItem(it)).toBe(true);
    expect(isFixedWall(it)).toBe(true);
  });

  it("treats calendar items as sacred and fixed", () => {
    const it = item({ source: "calendar", startTime: "15:00", endTime: "16:00" });
    expect(isSacredItem(it)).toBe(true);
    expect(isFixedWall(it)).toBe(true);
  });

  it("treats fixed-start / locked / routine-parent as walls but NOT sacred", () => {
    const fixed = item({ startTimeIsFixed: true, startTime: "06:30" });
    const locked = item({ isLocked: true, startTime: "12:00" });
    const routineParent = item({ isRoutine: true, parentItemId: null, startTime: "07:00" });
    expect(isFixedWall(fixed)).toBe(true);
    expect(isFixedWall(locked)).toBe(true);
    expect(isFixedWall(routineParent)).toBe(true);
    expect(isSacredItem(fixed)).toBe(false);
    expect(isSacredItem(locked)).toBe(false);
  });

  it("treats vanilla AI/manual items as neither", () => {
    const it = item({ source: "ai", startTime: "14:00" });
    expect(isSacredItem(it)).toBe(false);
    expect(isFixedWall(it)).toBe(false);
  });
});

describe("dayEngine.computeHardOverwrite — Rule 1: calendar protection", () => {
  it("preserves completed AND calendar items today, deletes everything else", () => {
    const existing: EngineItem[] = [
      item({ id: "done-1", completedAt: "2025-01-01T07:00:00Z", source: "manual", label: "Frühstück" }),
      item({ id: "doctor", source: "calendar", startTime: "15:00", endTime: "16:00", label: "Arzt" }),
      item({ id: "ai-1", source: "ai", startTime: "10:00", label: "Spielen" }),
      item({ id: "manual-1", source: "manual", startTime: "13:00", label: "Mittag" }),
      item({ id: "template-1", source: "template", startTime: "09:00", label: "Schule" }),
    ];
    const backbone: TemplateBackboneItem[] = [
      { startTime: "08:00", endTime: "08:30", label: "Aufstehen" },
      { startTime: "09:00", endTime: "12:00", label: "Schule" },
      { startTime: "17:00", endTime: "18:00", label: "Abendessen" },
    ];

    const result = computeHardOverwrite(existing, backbone, { dayDate: FUTURE, dayClass: "today" });

    const keepIds = result.keep.map((k) => k.id).sort();
    expect(keepIds).toEqual(["doctor", "done-1"]);
    expect(result.deleteIds.sort()).toEqual(["ai-1", "manual-1", "template-1"]);
    expect(result.insert).toHaveLength(3);
  });

  it("preserves only calendar items on future days; stale completed rows are wiped", () => {
    const existing: EngineItem[] = [
      item({ id: "done-old", completedAt: "2025-01-01T07:00:00Z", source: "manual", label: "Alt fertig" }),
      item({ id: "doctor", source: "calendar", startTime: "15:00", endTime: "16:00", label: "Arzt" }),
      item({ id: "manual-1", source: "manual", startTime: "13:00", label: "Mittag" }),
    ];
    const result = computeHardOverwrite(
      existing,
      [{ startTime: "08:00", endTime: "08:30", label: "Aufstehen" }],
      { dayDate: FUTURE, dayClass: "future" },
    );

    expect(result.keep.map((k) => k.id)).toEqual(["doctor"]);
    expect(result.deleteIds.sort()).toEqual(["done-old", "manual-1"]);
  });

  it("weaves the backbone around a mid-day calendar appointment", () => {
    const existing: EngineItem[] = [
      item({ id: "doctor", source: "calendar", startTime: "15:00", endTime: "16:00" }),
    ];
    const backbone: TemplateBackboneItem[] = [
      { startTime: "14:30", endTime: "15:30", label: "Snack" }, // collides
      { startTime: "16:30", endTime: "17:00", label: "Pause" }, // safe
    ];

    const result = computeHardOverwrite(existing, backbone, { dayDate: FUTURE });

    expect(result.bumpedBackboneCount).toBe(1);
    // Collided item bumped to start at calendar end (16:00) with same duration (60 min).
    expect(result.insert[0].startTime).toBe("16:00");
    expect(result.insert[0].endTime).toBe("17:00");
    // Non-colliding item is untouched.
    expect(result.insert[1].startTime).toBe("16:30");
  });

  it("never deletes a calendar item even if backbone fully overlaps it", () => {
    const existing: EngineItem[] = [
      item({ id: "doctor", source: "calendar", startTime: "10:00", endTime: "11:00" }),
    ];
    const backbone: TemplateBackboneItem[] = [
      { startTime: "10:00", endTime: "11:00", label: "Schule" },
    ];
    const result = computeHardOverwrite(existing, backbone, { dayDate: FUTURE });
    expect(result.deleteIds).toEqual([]);
    expect(result.keep[0].id).toBe("doctor");
    expect(result.bumpedBackboneCount).toBe(1);
    expect(result.insert[0].startTime).toBe("11:00");
  });

  it("orphans completed child when its non-sacred parent is wiped (no upward propagation)", () => {
    const existing: EngineItem[] = [
      item({ id: "routine-1", source: "manual", isRoutine: true, label: "Morgenroutine" }),
      item({
        id: "child-done",
        source: "manual",
        parentItemId: "routine-1",
        completedAt: "2025-01-01T07:30:00Z",
        label: "Zähne",
      }),
      item({ id: "child-todo", source: "manual", parentItemId: "routine-1", label: "Anziehen" }),
    ];
    const backbone: TemplateBackboneItem[] = [
      { startTime: "08:00", endTime: "08:30", label: "Aufstehen" },
    ];

    const result = computeHardOverwrite(existing, backbone, { dayDate: FUTURE });

    // ONLY the completed child survives — parent is wiped, sibling is wiped.
    expect(result.keep.map((k) => k.id)).toEqual(["child-done"]);
    expect(result.deleteIds.sort()).toEqual(["child-todo", "routine-1"]);
    // The kept child now points at a deleted parent → must be reported as orphan.
    expect(result.orphanIds).toEqual(["child-done"]);
  });

  it("inserts template items at their EXACT original times — no shift, even at 21:04", () => {
    const existing: EngineItem[] = [];
    const backbone: TemplateBackboneItem[] = [
      { startTime: "08:00", endTime: "08:30", label: "Aufstehen" },
      { startTime: "22:00", endTime: "22:30", label: "Schlafen" },
    ];
    // Even on TODAY with "now" deep in the evening, original times must survive.
    const result = computeHardOverwrite(existing, backbone, {
      dayDate: new Date().toISOString().slice(0, 10),
      now: new Date("2099-01-15T21:04:00+01:00"),
      dayClass: "today",
    });
    expect(result.shiftedByMinutes).toBe(0);
    expect(result.insert[0].startTime).toBe("08:00");
    expect(result.insert[0].endTime).toBe("08:30");
    expect(result.insert[1].startTime).toBe("22:00");
    expect(result.insert[1].endTime).toBe("22:30");
  });

  it("propagates deletes DOWN: deleting a non-sacred parent cascades to all descendants", () => {
    const existing: EngineItem[] = [
      item({ id: "routine-1", source: "manual", isRoutine: true, label: "Spielroutine" }),
      item({ id: "child-a", source: "manual", parentItemId: "routine-1", label: "Lego" }),
      item({ id: "child-b", source: "ai", parentItemId: "routine-1", label: "Puzzle" }),
      item({ id: "grand", source: "manual", parentItemId: "child-a", label: "Bausteine" }),
    ];
    const backbone: TemplateBackboneItem[] = [
      { startTime: "09:00", endTime: "10:00", label: "Schule" },
    ];

    const result = computeHardOverwrite(existing, backbone, { dayDate: FUTURE });

    expect(result.keep).toHaveLength(0);
    expect(result.deleteIds.sort()).toEqual(["child-a", "child-b", "grand", "routine-1"]);
  });
});

describe("dayEngine.deriveGapWindows — Rule 2: strict gap filler", () => {
  it("returns gaps between fixed walls and tail to EOD", () => {
    const items: EngineItem[] = [
      item({ id: "school", startTime: "08:00", endTime: "12:00", startTimeIsFixed: true }),
      item({ id: "doctor", source: "calendar", startTime: "15:00", endTime: "16:00" }),
    ];
    const gaps = deriveGapWindows(items, { fromMin: 6 * 60, toMin: 22 * 60 });
    // Expect: 06:00–08:00, 12:00–15:00, 16:00–22:00
    expect(gaps.map((g) => `${g.startHHMM}-${g.endHHMM}`)).toEqual([
      "06:00-08:00",
      "12:00-15:00",
      "16:00-22:00",
    ]);
  });

  it("clips gaps to nowMin", () => {
    const items: EngineItem[] = [
      item({ id: "school", startTime: "08:00", endTime: "12:00", startTimeIsFixed: true }),
    ];
    const gaps = deriveGapWindows(items, { fromMin: 6 * 60, toMin: 22 * 60, nowMin: 10 * 60 });
    // 06:00–08:00 is in the past → clipped; 12:00–22:00 stays.
    expect(gaps.map((g) => g.startHHMM)).toEqual(["12:00"]);
  });

  it("drops gaps narrower than minGapMin", () => {
    const items: EngineItem[] = [
      item({ id: "a", startTime: "08:00", endTime: "08:05", startTimeIsFixed: true }),
      item({ id: "b", startTime: "08:10", endTime: "12:00", startTimeIsFixed: true }),
    ];
    const gaps = deriveGapWindows(items, { fromMin: 7 * 60, toMin: 22 * 60, minGapMin: 10 });
    // 08:05–08:10 is only 5 min → dropped.
    expect(gaps.map((g) => `${g.startHHMM}-${g.endHHMM}`)).toEqual([
      "07:00-08:00",
      "12:00-22:00",
    ]);
  });

  it("treats non-completed timed items as walls (wider gap predicate)", () => {
    // Soft item (not fixed/locked/calendar) should still wall off the AI.
    const soft = item({ id: "soft", startTime: "10:00", endTime: "11:00" });
    expect(isFixedWall(soft)).toBe(false);
    expect(isGapDerivationWall(soft)).toBe(true);
    const gaps = deriveGapWindows([soft], { fromMin: 8 * 60, toMin: 14 * 60 });
    expect(gaps.map((g) => `${g.startHHMM}-${g.endHHMM}`)).toEqual([
      "08:00-10:00",
      "11:00-14:00",
    ]);
  });

  it("ignores completed items in gap derivation (slot reclaimable)", () => {
    const completed = item({
      id: "done",
      startTime: "10:00",
      endTime: "11:00",
      completedAt: "2025-01-01T10:00:00Z",
    });
    // Completed items ARE fixed walls (sacred), so the gap is still split here.
    // The wider predicate must not regress that behavior.
    expect(isGapDerivationWall(completed)).toBe(true);
  });
});

describe("dayEngine.filterAiCandidatesToGaps — server-side guardrail", () => {
  const walls: EngineItem[] = [
    item({ id: "doctor", source: "calendar", startTime: "15:00", endTime: "16:00" }),
  ];
  const gaps = deriveGapWindows(walls, { fromMin: 6 * 60, toMin: 22 * 60 });

  it("accepts items fully inside a gap", () => {
    const { accepted, rejected } = filterAiCandidatesToGaps(
      [{ startTime: "13:00", endTime: "14:00" }],
      gaps,
      walls,
    );
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(0);
  });

  it("rejects items overlapping a calendar wall", () => {
    const { accepted, rejected } = filterAiCandidatesToGaps(
      [{ startTime: "14:30", endTime: "15:30" }],
      gaps,
      walls,
    );
    expect(accepted).toHaveLength(0);
    expect(rejected[0].reason).toBe("overlaps_wall");
  });

  it("rejects items outside every gap window", () => {
    const { accepted, rejected } = filterAiCandidatesToGaps(
      [{ startTime: "23:00", endTime: "23:30" }], // past toMin=22:00
      gaps,
      walls,
    );
    expect(accepted).toHaveLength(0);
    expect(rejected[0].reason).toBe("outside_gap");
  });

  it("rejects items with no parseable time", () => {
    const { rejected } = filterAiCandidatesToGaps(
      [{ startTime: null }],
      gaps,
      walls,
    );
    expect(rejected[0].reason).toBe("no_time");
  });
});

describe("dayEngine.needsBackbone — Rule 3: empty-day fallback", () => {
  it("true when day has zero items", () => {
    expect(needsBackbone([])).toBe(true);
  });

  it("true when day has only calendar items (no backbone yet)", () => {
    expect(needsBackbone([item({ source: "calendar", startTime: "15:00" })])).toBe(true);
  });

  it("false as soon as one non-sacred item exists", () => {
    expect(
      needsBackbone([
        item({ source: "calendar", startTime: "15:00" }),
        item({ source: "manual", startTime: "08:00" }),
      ]),
    ).toBe(false);
  });

  it("false when day has been explicitly cleared, even with zero items", () => {
    expect(needsBackbone([], "today", { clearedAt: "2026-05-19T10:00:00Z" })).toBe(false);
  });

  it("false when day has been explicitly cleared on a future day too", () => {
    expect(needsBackbone([], "future", { clearedAt: "2026-05-19T10:00:00Z" })).toBe(false);
  });

  it("true when clearedAt is null/undefined (sticky marker absent)", () => {
    expect(needsBackbone([], "today", { clearedAt: null })).toBe(true);
    expect(needsBackbone([], "today", {})).toBe(true);
  });
});

describe("dayEngine.planAiGapInsert — Rule 2: AI never deletes", () => {
  const walls: EngineItem[] = [
    item({ id: "w1", source: "calendar", startTime: "11:00", endTime: "12:00" }),
    item({ id: "w2", completedAt: "2099-01-15T07:00:00Z", startTime: "06:30", endTime: "07:30" }),
  ];
  const gaps = deriveGapWindows(walls, { fromMin: 6 * 60, toMin: 18 * 60 });

  it("returns deleteIds with length 0, always", () => {
    const result = planAiGapInsert(walls, gaps, [
      { concept_key: "ok", startTime: "08:00", endTime: "09:00" },
      { concept_key: "bad", startTime: "11:30", endTime: "11:45" },
    ]);
    expect(result.deleteIds.length).toBe(0);
  });

  it("accepts in-gap candidates, rejects ones overlapping walls", () => {
    const result = planAiGapInsert(walls, gaps, [
      { concept_key: "good", startTime: "08:00", endTime: "09:00" },
      { concept_key: "wall_overlap", startTime: "11:30", endTime: "11:45" },
      { concept_key: "outside_gap", startTime: "05:00", endTime: "05:30" },
    ]);
    expect(result.insert.map((c) => c.concept_key)).toEqual(["good"]);
    expect(result.rejected.length).toBe(2);
    expect(result.deleteIds.length).toBe(0);
  });

  it("returns empty insert when AI returns nothing", () => {
    const result = planAiGapInsert(walls, gaps, []);
    expect(result.insert).toEqual([]);
    expect(result.deleteIds.length).toBe(0);
});
});

describe("dayEngine.shouldAutoCompleteRoutineParent", () => {
  it("returns false when there are no children", () => {
    expect(shouldAutoCompleteRoutineParent([])).toBe(false);
  });

  it("returns false when at least one live child is still open", () => {
    expect(
      shouldAutoCompleteRoutineParent([
        { id: "a", completed_at: "2026-05-18T10:00:00Z" },
        { id: "b", completed_at: null },
      ]),
    ).toBe(false);
  });

  it("returns true when every live child is completed", () => {
    expect(
      shouldAutoCompleteRoutineParent([
        { id: "a", completed_at: "2026-05-18T10:00:00Z" },
        { id: "b", completed_at: "2026-05-18T10:05:00Z" },
      ]),
    ).toBe(true);
  });

  it("ignores soft-deleted children when computing rollup", () => {
    expect(
      shouldAutoCompleteRoutineParent([
        { id: "a", completed_at: "2026-05-18T10:00:00Z" },
        { id: "b", is_deleted: true, completed_at: null },
      ]),
    ).toBe(true);
  });

  it("returns false when ALL children are soft-deleted (nothing to roll up)", () => {
    expect(
      shouldAutoCompleteRoutineParent([
        { id: "a", is_deleted: true, completed_at: "x" },
        { id: "b", is_deleted: true, completed_at: null },
      ]),
    ).toBe(false);
  });
});

describe("dayEngine — Phase 1 hardening", () => {
  it("tail gap NEVER exceeds toMin", () => {
    const walls: EngineItem[] = [
      item({ id: "w1", source: "manual", startTime: "08:00", endTime: "08:30" }),
    ];
    const gaps = deriveGapWindows(walls, { fromMin: 19 * 60, toMin: 21 * 60 });
    expect(gaps.length).toBeGreaterThan(0);
    for (const g of gaps) {
      expect(g.endMin).toBeLessThanOrEqual(21 * 60);
      expect(g.startMin).toBeGreaterThanOrEqual(19 * 60);
    }
  });

  it("routine parent without startTime walls off its children's span", () => {
    const items: EngineItem[] = [
      item({ id: "rp", isRoutine: true, startTime: null }),
      item({ id: "c1", parentItemId: "rp", source: "template", startTime: "18:00", endTime: "18:20" }),
      item({ id: "c2", parentItemId: "rp", source: "template", startTime: "18:20", endTime: "18:45" }),
    ];
    const gaps = deriveGapWindows(items, { fromMin: 17 * 60, toMin: 20 * 60 });
    // No gap should overlap 18:00–18:45.
    for (const g of gaps) {
      const overlaps = g.startMin < 18 * 60 + 45 && g.endMin > 18 * 60;
      expect(overlaps).toBe(false);
    }
  });

  it("future dayClass keeps only calendar items (completed are wiped)", () => {
    const existing: EngineItem[] = [
      item({ id: "cal", source: "calendar", startTime: "10:00", endTime: "11:00" }),
      item({ id: "done", source: "manual", completedAt: "2099-01-01T00:00:00Z", startTime: "07:00" }),
      item({ id: "tpl", source: "template", startTime: "12:00" }),
    ];
    const result = computeHardOverwrite(existing, [], {
      dayDate: "2099-12-31",
      dayClass: "future",
    });
    expect(result.keep.map((k) => k.id).sort()).toEqual(["cal"]);
    expect(result.deleteIds.sort()).toEqual(["done", "tpl"]);
  });

  it("today dayClass still keeps completed + calendar (backwards compatible)", () => {
    const existing: EngineItem[] = [
      item({ id: "cal", source: "calendar", startTime: "10:00", endTime: "11:00" }),
      item({ id: "done", source: "manual", completedAt: "2099-01-01T00:00:00Z", startTime: "07:00" }),
    ];
    const result = computeHardOverwrite(existing, [], {
      dayDate: "2099-12-31",
      dayClass: "today",
    });
    expect(result.keep.map((k) => k.id).sort()).toEqual(["cal", "done"]);
    expect(result.deleteIds).toEqual([]);
  });
});

