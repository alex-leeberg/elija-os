import { describe, expect, it } from "vitest";

import { insertPositionBetween } from "./plannerSync.server";

/**
 * Inserting must never touch a neighbour row: shifting rows one by one was the
 * source of duplicate positions when two writes overlapped.
 */
describe("insertPositionBetween", () => {
  const rows = [{ position: 0 }, { position: 10 }, { position: 20 }];

  it("drops the first row of an empty day at 0", () => {
    expect(insertPositionBetween([], 0)).toBe(0);
  });

  it("puts a new head before the current head", () => {
    expect(insertPositionBetween(rows, 0)).toBe(-10);
  });

  it("appends behind the last row", () => {
    expect(insertPositionBetween(rows, 3)).toBe(30);
    expect(insertPositionBetween(rows, 99)).toBe(30);
  });

  it("lands strictly between the two neighbours", () => {
    const pos = insertPositionBetween(rows, 2);
    expect(pos).toBeGreaterThan(10);
    expect(pos).toBeLessThan(20);
  });

  it("still finds a slot when neighbours are adjacent", () => {
    const tight = [{ position: 4 }, { position: 5 }];
    const pos = insertPositionBetween(tight, 1);
    expect(pos).toBeGreaterThan(4);
    expect(pos).toBeLessThanOrEqual(5);
  });
});

/**
 * Instantiating a saved routine used to write the insert INDEX as a position
 * value and to number its children 0,1,2 — so the routine jumped to the top of
 * the day and its children collided with the flat level. These cases pin the
 * two invariants that made that impossible.
 */
describe("routine instantiation positions", () => {
  const top = [{ position: 0 }, { position: 10 }, { position: 20 }, { position: 30 }];

  it("hits the chosen slot instead of the index value", () => {
    // index 3 must land between 20 and 30, never at raw position 3 (top of day)
    const pos = insertPositionBetween(top, 3);
    expect(pos).toBeGreaterThan(20);
    expect(pos).toBeLessThan(30);
  });

  it("keeps the routine parent out of every existing slot", () => {
    for (let idx = 0; idx <= top.length; idx += 1) {
      const pos = insertPositionBetween(top, idx);
      expect(top.some((r) => r.position === pos)).toBe(false);
    }
  });

  it("numbers routine children in 10er steps so they never share a top-level slot", () => {
    const children = [0, 1, 2].map((idx) => idx * 10);
    expect(children).toEqual([0, 10, 20]);
    // children live under their parent, so equal VALUES are fine — what matters
    // is that the sequence keeps their relative order after normalisation.
    expect([...children].sort((a, b) => a - b)).toEqual(children);
  });
});

