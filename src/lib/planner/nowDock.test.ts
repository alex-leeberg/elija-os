import { describe, expect, it } from "vitest";
import { resolveDockedPrediction } from "@elija-os/core/energy/scrollPrediction";
import { isNowDocked } from "./liveNavi";
import { shouldMagnetToNow } from "./nowScroll";

const base = { thresholdPx: 200, dragging: false, toolboxMoving: false, targetedScroll: false, cooldownElapsed: true };

describe("Now docking", () => {
  it("is docked when the Now box touches the toolbox", () => {
    expect(isNowDocked(120, 120)).toBe(true);
    expect(isNowDocked(122, 120)).toBe(true);
    expect(isNowDocked(140, 120)).toBe(false);
  });
  it("docked always reads Now for the Now row, never Zuvor", () => {
    expect(resolveDockedPrediction({ rowId: "past", phase: "earlier" }, "now-row")).toEqual({ rowId: "now-row", phase: "now" });
  });
  it("undocked keeps the normal prediction", () => {
    expect(resolveDockedPrediction({ rowId: "past", phase: "earlier" }, null)).toEqual({ rowId: "past", phase: "earlier" });
  });
  it("magnet pulls a small gap closed but never during edits or drawers", () => {
    expect(shouldMagnetToNow({ ...base, distancePx: 4, minPx: 1 })).toBe(true);
    expect(shouldMagnetToNow({ ...base, distancePx: 4, minPx: 1, dragging: true })).toBe(false);
    expect(shouldMagnetToNow({ ...base, distancePx: 4, minPx: 1, toolboxMoving: true })).toBe(false);
    expect(shouldMagnetToNow({ ...base, distancePx: 400, minPx: 1 })).toBe(false);
  });
});

import { isNowDocked as _docked, liveNowDockDistance } from "./liveNavi";
describe("jump ends docked", () => {
  it("scrolling by the dock distance makes the box docked", () => {
    const top = 412, bottom = 140;
    const d = liveNowDockDistance(top, bottom);
    expect(_docked(top - d, bottom)).toBe(true);
  });
});
