/**
 * V2 AI past-guard contract — locks the rule that the AI is forbidden from
 * scheduling new items into past gaps, even though human parents can freely
 * mutate past rows (lock / drag / complete / delete).
 */
import { describe, expect, it } from "vitest";

import { deriveGapWindows } from "@/lib/planner/dayEngine";

type EngineItem = Parameters<typeof deriveGapWindows>[0][number];

function hhmm(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function wall(startMin: number, endMin: number): EngineItem {
  return {
    id: `${startMin}-${endMin}`,
    startTime: hhmm(startMin),
    endTime: hhmm(endMin),
    startTimeIsFixed: true,
  } as EngineItem;
}

describe("AI past-guard — deriveGapWindows respects nowMin", () => {
  it("drops a gap window that is entirely in the past", () => {
    // Walls: 06:00–07:00 and 09:00–10:00 → raw gap 07:00–09:00.
    // With now=10:00, that gap is fully behind; must be dropped.
    const walls = [wall(6 * 60, 7 * 60), wall(9 * 60, 10 * 60)];
    const gaps = deriveGapWindows(walls, {
      fromMin: 6 * 60,
      toMin: 22 * 60,
      nowMin: 10 * 60,
    });
    expect(gaps.find((g) => g.startMin < 10 * 60 && g.endMin <= 10 * 60)).toBeUndefined();
  });

  it("clamps a straddling gap to start at nowMin", () => {
    // Wall 08:00–08:15 then nothing until toMin → gap starts at 08:15,
    // but with now=10:00 it must be clamped to 10:00.
    const walls = [wall(8 * 60, 8 * 60 + 15)];
    const gaps = deriveGapWindows(walls, {
      fromMin: 6 * 60,
      toMin: 22 * 60,
      nowMin: 10 * 60,
    });
    const future = gaps.find((g) => g.endMin > 10 * 60);
    expect(future).toBeDefined();
    expect(future!.startMin).toBeGreaterThanOrEqual(10 * 60);
  });

  it("future-day mode (no nowMin) preserves the raw past gap — humans only", () => {
    const walls = [wall(6 * 60, 7 * 60), wall(9 * 60, 10 * 60)];
    const gaps = deriveGapWindows(walls, { fromMin: 6 * 60, toMin: 22 * 60 });
    expect(gaps.some((g) => g.startMin === 7 * 60 && g.endMin === 9 * 60)).toBe(true);
  });
});
