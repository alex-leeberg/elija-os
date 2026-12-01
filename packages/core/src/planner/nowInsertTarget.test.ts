import { describe, expect, it } from "vitest";
import { createNowInsertTarget, resolveLiveInsertIndex, liveInsertWriteTarget } from "./liveInsertTarget";

const rows = [
  { id: "a", status: "completed" },
  { id: "bed", status: "active" },
];

describe("createNowInsertTarget", () => {
  it("puts a new activity before the open bedtime card", () => {
    const t = createNowInsertTarget(rows, "bed", true)!;
    expect(resolveLiveInsertIndex(rows, liveInsertWriteTarget(t))).toBe(1);
  });
  it("keeps inserting after Now for normal cards", () => {
    const t = createNowInsertTarget(rows, "bed", false)!;
    expect(resolveLiveInsertIndex(rows, liveInsertWriteTarget(t))).toBe(2);
  });
  it("second insert also lands before bedtime, after the first", () => {
    const after = [{ id: "a", status: "completed" }, { id: "new1" }, { id: "bed" }];
    const t = createNowInsertTarget(after, "new1", false)!;
    expect(resolveLiveInsertIndex(after, liveInsertWriteTarget(t))).toBe(2);
  });
});

import { advanceLiveInsertTarget, clampInsertTargetToNow } from "./liveInsertTarget";
describe("night pause insert keeps bedtime last", () => {
  it("advance + clamp still lands before bedtime", () => {
    const rows = [{ id: "past1" }, { id: "bed" }];
    const t = createNowInsertTarget(rows, "bed", true)!;
    const adv = clampInsertTargetToNow(rows, advanceLiveInsertTarget(rows, t), "bed", true);
    expect(adv.beforeItemId).toBe("bed");
    expect(resolveLiveInsertIndex(rows, adv)).toBe(1);
  });
});
