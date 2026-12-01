import { describe, expect, it } from "vitest";
import { defaultMultiThemeSelection, multiThemeEtaSeconds, multiThemeProgress, multiThemeTotalFish } from "./multiThemePlan";

describe("multi-theme generation plan", () => {
  it("preselects only generatable themes still missing the picture", () => {
    expect(
      defaultMultiThemeSelection([
        { id: "a", hasPicture: false, busy: false, generatable: true },
        { id: "b", hasPicture: true, busy: false, generatable: true },
        { id: "c", hasPicture: false, busy: false, generatable: false },
        { id: "d", hasPicture: false, busy: true, generatable: true },
      ]),
    ).toEqual(["a"]);
  });
  it("charges themes × model price", () => {
    expect(multiThemeTotalFish(4, "gpt-image-2.5-sunburst")).toBe(4);
    expect(multiThemeTotalFish(4, "gemini-3-pro-image")).toBe(48);
  });
  it("estimates in parallel waves of three", () => {
    expect(multiThemeEtaSeconds(0)).toBe(0);
    expect(multiThemeEtaSeconds(3)).toBe(25);
    expect(multiThemeEtaSeconds(4)).toBe(50);
  });
  it("sums progress across theme jobs", () => {
    const p = multiThemeProgress([
      { status: "done", done: 1, failed: 0, total: 1 },
      { status: "running", done: 0, failed: 0, total: 1 },
    ]);
    expect(p).toMatchObject({ total: 2, handled: 1, percent: 50, running: true });
  });
});
