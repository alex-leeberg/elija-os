import { describe, expect, it } from "vitest";

import {
  classifyAssetResolution,
  readAssetDimensions,
  resolutionBadgeText,
} from "./imageResolution";

describe("readAssetDimensions", () => {
  it("reads the optimized upload metadata", () => {
    expect(readAssetDimensions({ optimized_width: 800, optimized_height: 800 })).toEqual({
      width: 800,
      height: 800,
    });
  });

  it("accepts backfilled plain dimensions", () => {
    expect(readAssetDimensions({ width: 1600, height: 1200 })).toEqual({
      width: 1600,
      height: 1200,
    });
  });

  it("returns null when nothing usable is stored", () => {
    expect(readAssetDimensions(null)).toBeNull();
    expect(readAssetDimensions({ source: "manual_upload" })).toBeNull();
    expect(readAssetDimensions({ optimized_width: 0, optimized_height: 0 })).toBeNull();
  });
});

describe("classifyAssetResolution", () => {
  it("flags the old 800 px ceiling", () => {
    expect(classifyAssetResolution({ optimized_width: 800, optimized_height: 800 })).toEqual({
      state: "legacy",
      width: 800,
      height: 800,
    });
  });

  it("clears artwork at the new budget", () => {
    expect(classifyAssetResolution({ optimized_width: 1600, optimized_height: 1200 }).state).toBe(
      "ok",
    );
  });

  it("says unknown when dimensions were never recorded", () => {
    expect(classifyAssetResolution({ source: "ai_generated" })).toEqual({ state: "unknown" });
  });
});

describe("resolutionBadgeText", () => {
  it("shows nothing for good artwork", () => {
    expect(resolutionBadgeText({ state: "ok", width: 1600, height: 1600 })).toBeNull();
  });

  it("shows the longest edge for legacy artwork", () => {
    expect(resolutionBadgeText({ state: "legacy", width: 800, height: 600 })).toBe("800 px");
    expect(resolutionBadgeText({ state: "unknown" })).toBe("? px");
  });
});
