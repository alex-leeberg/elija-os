import { describe, expect, it } from "vitest";

import { visiblePauseActionIds } from "./pauseActionVisibility";

describe("visiblePauseActionIds", () => {
  it("free choice offers swapping, not delay", () => {
    expect(visiblePauseActionIds("free_choice", false)).toEqual(["flow", "choice", "talk", "parents"]);
  });
  it("flexible offers delay, not swapping", () => {
    expect(visiblePauseActionIds("flexible", false)).toEqual(["flow", "delay", "talk", "parents"]);
  });
  it("fixed anchor keeps only help and talk", () => {
    expect(visiblePauseActionIds("fixed_anchor", false)).toEqual(["flow", "talk", "parents"]);
  });
  it("adds steps when the activity has micro-steps", () => {
    expect(visiblePauseActionIds("fixed_anchor", true)).toContain("steps");
  });
});
