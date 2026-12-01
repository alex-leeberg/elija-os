import { describe, expect, it } from "vitest";

import {
  MIN_KID_THEME_COVERAGE,
  kidThemeOptions,
  kidThemeSwitcherVisible,
  pickThemeSampleKey,
  themeCoverage,
} from "./themeCoverage";


describe("themeCoverage", () => {
  it("counts the share of today's activities a theme can paint", () => {
    expect(themeCoverage(["a", "b", "c", "d"], ["a", "b", "c"])).toBeCloseTo(0.75);
  });

  it("treats an empty day as fully covered", () => {
    expect(themeCoverage([], [])).toBe(1);
  });

  it("ignores artwork for activities that are not planned today", () => {
    expect(themeCoverage(["a"], ["a", "x", "y"])).toBe(1);
  });
});

describe("kidThemeOptions", () => {
  const candidates = [
    { setId: "full", name: "Klar", coveredKeys: ["a", "b", "c", "d", "e"] },
    { setId: "thin", name: "Aquarell", coveredKeys: ["a"] },
  ];
  const today = ["a", "b", "c", "d", "e"];

  it("drops themes below the coverage threshold when two others qualify", () => {
    const options = kidThemeOptions({
      todayConceptKeys: today,
      candidates: [...candidates, { setId: "full2", name: "Bunt", coveredKeys: today }],
      activeSetId: "full",
    });
    expect(options.map((o) => o.setId).sort()).toEqual(["full", "full2"]);
  });

  it("tops up with the best-covered theme so the switcher never vanishes", () => {
    const options = kidThemeOptions({
      todayConceptKeys: today,
      candidates: [...candidates, { setId: "empty", name: "Leer", coveredKeys: [] }],
      activeSetId: "full",
    });
    expect(options.map((o) => o.setId).sort()).toEqual(["full", "thin"]);
  });

  it("always keeps the active theme, even when it is thin today", () => {
    const options = kidThemeOptions({ todayConceptKeys: today, candidates, activeSetId: "thin" });
    expect(options.map((o) => o.setId).sort()).toEqual(["full", "thin"]);
  });

  it("sorts alphabetically so the tiles never jump around", () => {
    const options = kidThemeOptions({
      todayConceptKeys: ["a"],
      candidates,
      activeSetId: null,
    });
    expect(options.map((o) => o.name)).toEqual(["Aquarell", "Klar"]);
  });

  it("uses an 80% threshold", () => {
    expect(MIN_KID_THEME_COVERAGE).toBe(0.8);
  });
});

describe("kidThemeSwitcherVisible", () => {
  const option = { setId: "a", name: "A", coverage: 1, eligible: true };

  it("hides the button when the parent switched it off", () => {
    expect(kidThemeSwitcherVisible({ enabled: false, options: [option, option] })).toBe(false);
  });

  it("hides the button when there is nothing to choose", () => {
    expect(kidThemeSwitcherVisible({ enabled: true, options: [option] })).toBe(false);
  });

  it("shows the button with two or more themes", () => {
    expect(kidThemeSwitcherVisible({ enabled: true, options: [option, option] })).toBe(true);
  });
});

describe("pickThemeSampleKey", () => {
  it("prefers the active card's concept", () => {
    expect(
      pickThemeSampleKey({
        activeConceptKey: "play",
        todayConceptKeys: ["teeth", "play"],
        availableKeys: ["teeth", "play"],
      }),
    ).toBe("play");
  });

  it("falls back to the first covered concept from today", () => {
    expect(
      pickThemeSampleKey({
        activeConceptKey: "play",
        todayConceptKeys: ["teeth", "play"],
        availableKeys: ["teeth"],
      }),
    ).toBe("teeth");
  });

  it("returns null when the theme paints nothing from today", () => {
    expect(
      pickThemeSampleKey({
        activeConceptKey: null,
        todayConceptKeys: ["teeth"],
        availableKeys: ["walk"],
      }),
    ).toBeNull();
  });
});
