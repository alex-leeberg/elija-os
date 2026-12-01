import { describe, expect, it } from "vitest";
import { planSwitchFromNow, type AdjustDayRow } from "./dayAdjust";

const row = (id: string, startTime: string | null, extra: Partial<AdjustDayRow> = {}): AdjustDayRow => ({
  id, parentId: null, startTime, completedAt: null, vetoedAt: null, isLocked: false, startTimeIsFixed: false, source: "template", ...extra,
});
const NOW = 12 * 60;

describe("planSwitchFromNow", () => {
  it("keeps everything that started before now", () => {
    const r = planSwitchFromNow([row("a", "08:00"), row("b", "11:45"), row("c", "13:00")], [], NOW);
    expect(r.removeIds).toEqual(["c"]);
  });
  it("never removes done, refused, locked, fixed or calendar rows after now", () => {
    const r = planSwitchFromNow([
      row("done", "13:00", { completedAt: "x" }),
      row("veto", "13:00", { vetoedAt: "x" }),
      row("lock", "14:00", { isLocked: true }),
      row("fix", "15:00", { startTimeIsFixed: true }),
      row("cal", "16:00", { source: "calendar" }),
    ], [], NOW);
    expect(r.removeIds).toEqual([]);
  });
  it("keeps an untimed running card and everything before it", () => {
    const r = planSwitchFromNow([
      row("a", null, { position: 1, completedAt: "x" }),
      row("b", null, { position: 2 }),
    ], [], NOW);
    expect(r.removeIds).toEqual([]);
  });
  it("removes children with their parent but keeps a parent holding a done child", () => {
    const r = planSwitchFromNow([
      row("p", "13:00"), row("c1", null, { parentId: "p" }),
      row("q", "14:00"), row("d", null, { parentId: "q", completedAt: "x" }),
    ], [], NOW);
    expect(r.removeIds.sort()).toEqual(["c1", "p"]);
  });
  it("brings only template steps from now on, with their children", () => {
    const r = planSwitchFromNow([], [
      { id: "t1", parentId: null, startTime: "07:00" },
      { id: "t2", parentId: null, startTime: "12:00" },
      { id: "t2c", parentId: "t2", startTime: null },
    ], NOW);
    expect(r.insertTemplateIds).toEqual(["t2", "t2c"]);
  });
  it("replaces open untimed rows after the running card", () => {
    const r = planSwitchFromNow([
      row("done", null, { position: 1, completedAt: "x" }),
      row("now", null, { position: 2, status: "active" }),
      row("next", null, { position: 3 }),
      row("later", null, { position: 4 }),
      row("lockd", null, { position: 5, isLocked: true }),
    ], [], NOW);
    expect(r.removeIds.sort()).toEqual(["later", "next"]);
  });
  it("uses the first open row as running card when none is active", () => {
    const r = planSwitchFromNow([
      row("done", null, { position: 1, completedAt: "x" }),
      row("open1", null, { position: 2 }),
      row("open2", null, { position: 3 }),
    ], [], NOW);
    expect(r.removeIds).toEqual(["open2"]);
  });
  it("continues an untimed template after the twin of the running card", () => {
    const r = planSwitchFromNow(
      [row("now", null, { position: 1, status: "active", conceptKey: "lunch" })],
      [
        { id: "t1", parentId: null, startTime: null, conceptKey: "wake" },
        { id: "t2", parentId: null, startTime: null, conceptKey: "lunch" },
        { id: "t3", parentId: null, startTime: null, conceptKey: "garden" },
        { id: "t3c", parentId: "t3", startTime: null },
      ],
      NOW,
    );
    expect(r.insertTemplateIds).toEqual(["t3", "t3c"]);
  });
  it("brings all untimed template steps when the running card has no twin", () => {
    const r = planSwitchFromNow(
      [row("now", null, { position: 1, status: "active", conceptKey: "car" })],
      [
        { id: "t1", parentId: null, startTime: null, conceptKey: "wake" },
        { id: "t2", parentId: null, startTime: null, label: "Garten" },
      ],
      NOW,
    );
    expect(r.insertTemplateIds).toEqual(["t1", "t2"]);
  });
});
