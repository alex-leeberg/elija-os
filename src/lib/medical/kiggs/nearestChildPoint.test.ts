import { describe, expect, it } from "vitest";

import { nearestChildAgeMonths } from "./nearestChildPoint";

const VIEW: [number, number] = [0, 60]; // 5y view → span 60, default limit = 20

describe("nearestChildAgeMonths", () => {
  it("returns null when no points", () => {
    expect(nearestChildAgeMonths([], 24, VIEW)).toBeNull();
  });

  it("snaps to the mathematically closest point", () => {
    const pts = [{ ageMonths: 12 }, { ageMonths: 30 }, { ageMonths: 48 }];
    expect(nearestChildAgeMonths(pts, 20, VIEW)).toBe(12);
    expect(nearestChildAgeMonths(pts, 24, VIEW)).toBe(30);
    expect(nearestChildAgeMonths(pts, 47, VIEW)).toBe(48);
  });

  it("returns null when the closest point is farther than the snap limit", () => {
    const pts = [{ ageMonths: 12 }];
    // cursor 50 vs only point at 12 → distance 38 > default limit 20
    expect(nearestChildAgeMonths(pts, 50, VIEW)).toBeNull();
  });

  it("respects an explicit maxSnapDistance", () => {
    const pts = [{ ageMonths: 12 }, { ageMonths: 30 }];
    expect(nearestChildAgeMonths(pts, 24, VIEW, 1)).toBeNull();
    expect(nearestChildAgeMonths(pts, 24, VIEW, 10)).toBe(30);
  });

  it("scales the default snap window with viewDomain span (zoomed-in is tighter)", () => {
    const pts = [{ ageMonths: 12 }, { ageMonths: 30 }];
    // span 6 → default limit 2. Cursor at 24 is 6 away from 30 → no snap.
    expect(nearestChildAgeMonths(pts, 24, [22, 28])).toBeNull();
    // span 60 → default limit 20. Cursor at 24 → snaps to 30.
    expect(nearestChildAgeMonths(pts, 24, [0, 60])).toBe(30);
  });

  it("ignores non-finite cursor input", () => {
    expect(nearestChildAgeMonths([{ ageMonths: 12 }], NaN, VIEW)).toBeNull();
  });
});
