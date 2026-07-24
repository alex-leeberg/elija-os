import { describe, expect, it } from "vitest";
import {
  PRESET_KEYS,
  detectActivePreset,
  presetToDomain,
  presetToDomainWithMarkers,
} from "./presetZoom";

const dob = new Date("2020-01-01T00:00:00Z");
const DAYS_PER_MONTH = 30.4375;

describe("presetToDomain (padded)", () => {
  it("returns the padded 1W window for an older child (markers unpadded)", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const r = presetToDomainWithMarkers(dob, "1w", now)!;
    const rawSpan = 7 / DAYS_PER_MONTH;
    const span = r.domain[1] - r.domain[0];
    // 1w preset uses 20% pad on each side -> span = raw * 1.4
    expect(span).toBeCloseTo(rawSpan * 1.4, 3);
    // Markers are the actual preset boundaries (unpadded).
    expect(r.markers[1] - r.markers[0]).toBeCloseTo(rawSpan, 3);
    expect(r.markers[1]).toBeCloseTo(72, 0);
  });

  it("clamps to 0 when 3Y preset reaches before birth (toddler)", () => {
    const youngDob = new Date("2024-01-01T00:00:00Z");
    const now = new Date("2026-01-01T00:00:00Z"); // age ~24 mo
    const r = presetToDomainWithMarkers(youngDob, "3y", now)!;
    // markers clamp at birth on the left
    expect(r.markers[0]).toBe(0);
    expect(r.markers[1]).toBeCloseTo(24, 0);
    expect(r.domain[0]).toBe(0); // padded left also clamps to 0
    // 3y uses 10% pad on the right -> hi ≈ 24 + 2.4
    expect(r.domain[1]).toBeGreaterThan(r.markers[1]);
  });

  it("returns null when `now` predates dob", () => {
    const futureDob = new Date("2030-01-01T00:00:00Z");
    const now = new Date("2026-01-01T00:00:00Z");
    expect(presetToDomain(futureDob, "1m", now)).toBeNull();
    expect(presetToDomainWithMarkers(futureDob, "1m", now)).toBeNull();
  });

  it("produces monotonically widening windows for 1W < 1M < 1Q < 1Y < 3Y", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const spans = PRESET_KEYS.map((k) => {
      const d = presetToDomain(dob, k, now)!;
      return d[1] - d[0];
    });
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i]).toBeGreaterThan(spans[i - 1]);
    }
  });

  it("guarantees a non-zero window for 1W on a brand-new newborn", () => {
    const newbornDob = new Date("2026-01-01T00:00:00Z");
    const now = new Date("2026-01-04T00:00:00Z"); // 3 days old
    const d = presetToDomain(newbornDob, "1w", now);
    expect(d).not.toBeNull();
    expect(d![0]).toBe(0);
    expect(d![1]).toBeGreaterThan(0);
  });

  it("small presets use 20% padding, large presets 10%", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const oneW = presetToDomainWithMarkers(dob, "1w", now)!;
    const oneY = presetToDomainWithMarkers(dob, "1y", now)!;
    const oneWRaw = oneW.markers[1] - oneW.markers[0];
    const oneYRaw = oneY.markers[1] - oneY.markers[0];
    const oneWPaddedSpan = oneW.domain[1] - oneW.domain[0];
    const oneYPaddedSpan = oneY.domain[1] - oneY.domain[0];
    expect(oneWPaddedSpan / oneWRaw).toBeCloseTo(1.4, 3);
    expect(oneYPaddedSpan / oneYRaw).toBeCloseTo(1.2, 3);
  });
});

describe("detectActivePreset", () => {
  it("returns the preset that produced the domain", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const d = presetToDomain(dob, "1m", now)!;
    expect(detectActivePreset(dob, d, now)).toBe("1m");
  });

  it("returns null after manual pan away", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const d = presetToDomain(dob, "1y", now)!;
    const drifted: [number, number] = [d[0] - 5, d[1] - 5];
    expect(detectActivePreset(dob, drifted, now)).toBeNull();
  });

  it("returns null when domain is null", () => {
    expect(detectActivePreset(dob, null, new Date())).toBeNull();
  });
});
