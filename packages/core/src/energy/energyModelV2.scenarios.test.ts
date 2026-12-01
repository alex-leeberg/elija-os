import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ENERGY_MODEL_V2_EPOCH,
  ENERGY_STEP_V2_GLYPH,
  energyStepV2FromDelta,
  projectEnergyModelV2,
} from "./energyModelV2";

describe("Energy model v2 scenarios", () => {
  it("a beloved but demanding activity still costs battery today", () => {
    const day = projectEnergyModelV2({
      startCharge: 80,
      items: [{ id: "party", step: "drain2", afterglowTendency: "none", durationMinutes: 30 }],
    });
    expect(day.endCharge).toBe(62);
  });

  it("a charging activity can still carry afterglow into tomorrow", () => {
    const day = projectEnergyModelV2({
      startCharge: 50,
      items: [{ id: "trampoline", step: "charge1", afterglowTendency: "often", durationMinutes: 30 }],
      afterglowFactor: 0.3,
    });
    expect(day.endCharge).toBe(59);
    expect(day.afterglow).toBeGreaterThan(0);
  });

  it("switches to v2 exactly on 2026-10-05", () => {
    expect(ENERGY_MODEL_V2_EPOCH).toBe("2026-10-05");
    expect("2026-10-04" >= ENERGY_MODEL_V2_EPOCH).toBe(false);
    expect("2026-10-05" >= ENERGY_MODEL_V2_EPOCH).toBe(true);
  });

  it("maps every legacy booking, including −30, onto the five glyphs", () => {
    expect(ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(-30)]).toBe("−−");
    expect(ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(-3)]).toBe("−");
    expect(ENERGY_STEP_V2_GLYPH[energyStepV2FromDelta(12)]).toBe("+");
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

describe("Energy glyph SSOT", () => {
  it("no app surface renders the legacy six-step glyphs", () => {
    const root = join(__dirname, "../../../../src");
    const offenders = walk(root).filter((file) =>
      /ENERGY_STEP_GLYPH\b|EnergyImpactPicker|planner:energy\.steps\./.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
