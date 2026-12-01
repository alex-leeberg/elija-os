import { describe, expect, it } from "vitest";

import { slugifyConceptLabel, uniqueConceptKey } from "./conceptKey";

describe("slugifyConceptLabel", () => {
  it("transliterates German umlauts", () => {
    expect(slugifyConceptLabel("Zähne putzen")).toBe("zaehne-putzen");
    expect(slugifyConceptLabel("Draußen spielen")).toBe("draussen-spielen");
    expect(slugifyConceptLabel("Öl wechseln")).toBe("oel-wechseln");
  });

  it("collapses punctuation and trims separators", () => {
    expect(slugifyConceptLabel("  Bad — Zeit!!  ")).toBe("bad-zeit");
    expect(slugifyConceptLabel("A/B & C")).toBe("a-b-c");
  });

  it("returns an empty string for label-less input", () => {
    expect(slugifyConceptLabel("")).toBe("");
    expect(slugifyConceptLabel("   ")).toBe("");
    expect(slugifyConceptLabel("!!!")).toBe("");
  });

  it("caps the length without leaving a trailing dash", () => {
    const out = slugifyConceptLabel(`${"a".repeat(47)} b`);
    expect(out.length).toBeLessThanOrEqual(48);
    expect(out.endsWith("-")).toBe(false);
  });
});

describe("uniqueConceptKey", () => {
  it("falls back to 'activity' for an empty label", () => {
    expect(uniqueConceptKey("")).toBe("activity");
  });

  it("returns the plain slug when free", () => {
    expect(uniqueConceptKey("Zähne putzen", ["bad"])).toBe("zaehne-putzen");
  });

  it("suffixes on collision, case-insensitively", () => {
    expect(uniqueConceptKey("Bad", ["bad"])).toBe("bad-2");
    expect(uniqueConceptKey("Bad", ["BAD", "bad-2"])).toBe("bad-3");
  });
});
