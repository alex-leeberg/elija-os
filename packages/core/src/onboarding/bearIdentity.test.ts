import { describe, expect, it } from "vitest";

import {
  BEAR_NAME_SUGGESTIONS,
  defaultCoreDirective,
  defaultSoul,
  isBearNameValid,
  normalizeBearName,
} from "./bearIdentity";

describe("normalizeBearName", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeBearName("  Mi  do ")).toBe("Mi do");
  });

  it("caps the length", () => {
    expect(normalizeBearName("B".repeat(80)).length).toBe(24);
  });

  it("requires at least two characters", () => {
    expect(isBearNameValid(" M ")).toBe(false);
    expect(isBearNameValid("Mido")).toBe(true);
    expect(isBearNameValid(null)).toBe(false);
  });
});

describe("seed copy", () => {
  it("offers realistic suggestions", () => {
    expect(BEAR_NAME_SUGGESTIONS).toContain("Mido");
    expect(BEAR_NAME_SUGGESTIONS.length).toBeGreaterThanOrEqual(3);
  });

  it("weaves bear and child name into the German drafts", () => {
    const directive = defaultCoreDirective("Elija", "Bruno");
    expect(directive).toContain("Bruno");
    expect(directive).toContain("Elija");
    const soul = defaultSoul("Elija", "Bruno");
    expect(soul).toContain("Bruno");
    expect(soul).toContain("Elija");
  });

  it("has an English variant", () => {
    expect(defaultCoreDirective("Luka", "Momo", "en")).toContain("I am Momo");
    expect(defaultSoul("Luka", "Momo", "en")).toContain("Momo is warm");
  });

  it("falls back when the bear has no name yet", () => {
    expect(defaultCoreDirective("Elija", "")).toContain("Mido");
  });
});
