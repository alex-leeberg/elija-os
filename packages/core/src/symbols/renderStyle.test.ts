import { describe, expect, it } from "vitest";

import {
  RENDER_STYLE_CONSTRAINTS,
  buildSymbolPrompt,
  effectiveHardConstraints,
  normalizeRenderStyle,
} from "./renderStyle";

describe("normalizeRenderStyle", () => {
  it("defaults unknown values to vector", () => {
    expect(normalizeRenderStyle(undefined)).toBe("vector");
    expect(normalizeRenderStyle(null)).toBe("vector");
    expect(normalizeRenderStyle("nonsense")).toBe("vector");
  });

  it("keeps photo", () => {
    expect(normalizeRenderStyle("photo")).toBe("photo");
  });
});

describe("effectiveHardConstraints", () => {
  it("uses the vector preset by default", () => {
    expect(effectiveHardConstraints(null, null)).toBe(RENDER_STYLE_CONSTRAINTS.vector);
    expect(effectiveHardConstraints(null, null)).toContain("AAC-style");
  });

  it("uses the photo preset and never injects vector commands", () => {
    const constraints = effectiveHardConstraints("photo", "");
    expect(constraints).toBe(RENDER_STYLE_CONSTRAINTS.photo);
    expect(constraints).toContain("photograph only");
    expect(constraints).not.toContain("AAC-style");
  });

  it("lets a set override the preset entirely", () => {
    expect(effectiveHardConstraints("vector", "  no shoes, no shirt  ")).toBe("no shoes, no shirt");
  });
});

describe("buildSymbolPrompt", () => {
  it("assembles style, activity and constraints", () => {
    const prompt = buildSymbolPrompt({
      designPrompt: " Flat pastel style ",
      activityPrompt: " brushing teeth ",
      designType: "vector",
    });
    expect(prompt).toBe(
      `Flat pastel style\n\nActivity concept: brushing teeth\n\nHard constraints: ${RENDER_STYLE_CONSTRAINTS.vector}`,
    );
  });

  it("keeps photo prompts free of vector instructions", () => {
    const prompt = buildSymbolPrompt({
      designPrompt: "Kodak Portra 400 documentary photo",
      activityPrompt: "sitting on the sofa",
      designType: "photo",
    });
    expect(prompt).toContain("photograph only");
    expect(prompt).not.toContain("AAC-style");
    expect(prompt).not.toContain("clean background");
  });

  it("respects the length cap", () => {
    const prompt = buildSymbolPrompt({
      designPrompt: "x".repeat(5000),
      activityPrompt: "y",
      maxLength: 100,
    });
    expect(prompt).toHaveLength(100);
  });
});

describe("buildSymbolPrompt without a style prompt", () => {
  it("omits the style block entirely instead of leading blank lines", () => {
    const out = buildSymbolPrompt({
      designPrompt: "  ",
      activityPrompt: "Brushing teeth",
      designType: "vector",
    });
    expect(out.startsWith("Activity concept: Brushing teeth")).toBe(true);
    expect(out).toContain("Hard constraints:");
    expect(out).not.toContain("\n\n\n");
  });

  it("keeps photo guardrails for a style-less photo set", () => {
    const out = buildSymbolPrompt({ designPrompt: null, activityPrompt: "Dinner", designType: "photo" });
    expect(out).toContain("photograph only");
  });
});
