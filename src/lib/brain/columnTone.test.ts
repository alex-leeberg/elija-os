import { describe, expect, it } from "vitest";

import { brainColumnTone, type BrainColumnKey } from "./columnTone";

const KEYS: BrainColumnKey[] = ["executive", "interaction", "memory", "infra"];

describe("brainColumnTone", () => {
  it("returns a tone for every brain region", () => {
    for (const key of KEYS) {
      const tone = brainColumnTone(key);
      expect(tone.panel).toMatch(/agent-board-lane/);
      expect(tone.card).toMatch(/agent-board-card/);
      expect(tone.chip).toBeTruthy();
      expect(tone.trace).toMatch(/^agent-trace-/);
    }
  });

  it("keeps one dark lane material while exposing a restrained region edge", () => {
    for (const key of KEYS) expect(brainColumnTone(key).panel).toMatch(/^agent-board-lane /);
    expect(new Set(KEYS.map((k) => brainColumnTone(k).panel)).size).toBe(KEYS.length);
  });

  it("carries region identity in the card border and the chip tone", () => {
    const borders = KEYS.map((k) => brainColumnTone(k).card);
    expect(new Set(borders).size).toBe(KEYS.length);
    for (const card of borders) expect(card).toMatch(/agent-trace-/);
    const chips = KEYS.map((k) => brainColumnTone(k).chip);
    expect(new Set(chips).size).toBe(KEYS.length);
  });
});
