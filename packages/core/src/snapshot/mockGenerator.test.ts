import { describe, expect, it } from "vitest";

import {
  DEMO_CHILD,
  generateMockIntradayVitals,
  generateMockDataset,
  generateMockDocumentStubs,
  generateMockGrowthPoints,
  generateMockSymptomEntries,
} from "./mockGenerator";

const ENDS_ON = "2026-07-26";

describe("generateMockGrowthPoints", () => {
  it("is deterministic for the same seed", () => {
    const a = generateMockGrowthPoints({ endsOn: ENDS_ON });
    const b = generateMockGrowthPoints({ endsOn: ENDS_ON });
    expect(a).toEqual(b);
  });

  it("differs for a different seed", () => {
    const a = generateMockGrowthPoints({ endsOn: ENDS_ON, seed: 1 });
    const b = generateMockGrowthPoints({ endsOn: ENDS_ON, seed: 2 });
    expect(a).not.toEqual(b);
  });

  it("emits quarterly points in ascending date order", () => {
    const points = generateMockGrowthPoints({ endsOn: ENDS_ON, months: 24 });
    expect(points.length).toBeGreaterThanOrEqual(8);
    const dates = points.map((p) => p.measuredOn);
    expect([...dates].sort()).toEqual(dates);
  });

  it("stays inside plausible KiGGS-adjacent bands for a 5-7 year old", () => {
    for (const p of generateMockGrowthPoints({ endsOn: ENDS_ON, months: 24 })) {
      expect(p.heightCm).toBeGreaterThan(95);
      expect(p.heightCm).toBeLessThan(135);
      expect(p.weightKg).toBeGreaterThan(13);
      expect(p.weightKg).toBeLessThan(30);
      expect(p.bmi).toBeGreaterThan(11);
      expect(p.bmi).toBeLessThan(20);
      expect(p.ageMonths).toBeGreaterThan(0);
    }
  });

  it("grows monotonically in height across the window", () => {
    const points = generateMockGrowthPoints({ endsOn: ENDS_ON, months: 24 });
    const first = points[0]!;
    const last = points[points.length - 1]!;
    expect(last.heightCm).toBeGreaterThan(first.heightCm);
    expect(last.weightKg).toBeGreaterThan(first.weightKg);
  });
});

describe("generateMockSymptomEntries", () => {
  it("is deterministic and newest-first", () => {
    const a = generateMockSymptomEntries({ endsOn: ENDS_ON });
    const b = generateMockSymptomEntries({ endsOn: ENDS_ON });
    expect(a).toEqual(b);
    const dates = a.map((e) => e.loggedOn);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("respects count and severity bounds", () => {
    const entries = generateMockSymptomEntries({ endsOn: ENDS_ON, count: 7 });
    expect(entries).toHaveLength(7);
    for (const e of entries) {
      expect(e.severity).toBeGreaterThanOrEqual(1);
      expect(e.severity).toBeLessThanOrEqual(5);
      expect(e.note.length).toBeGreaterThan(0);
      expect(e.loggedOn <= ENDS_ON).toBe(true);
    }
  });
});

describe("generateMockDocumentStubs", () => {
  it("returns 3 file-less stubs by default", () => {
    const docs = generateMockDocumentStubs({ endsOn: ENDS_ON });
    expect(docs).toHaveLength(5);
    for (const d of docs) {
      expect(d.storagePath).toBeNull();
      expect(d.issuedOn < ENDS_ON).toBe(true);
      expect(d.issuer).toMatch(/Beispiel|SPZ/);
    }
  });

  it("clamps count to the template pool", () => {
    expect(generateMockDocumentStubs({ endsOn: ENDS_ON, count: 99 })).toHaveLength(5);
    expect(generateMockDocumentStubs({ endsOn: ENDS_ON, count: 0 })).toHaveLength(1);
  });
});

describe("generateMockDataset", () => {
  it("bundles growth, symptoms and documents alongside vitals", () => {
    const dataset = generateMockDataset({ endsOn: ENDS_ON, days: 30 });
    expect(dataset.child).toEqual(DEMO_CHILD);
    expect(dataset.observations.length).toBe(90);
    expect(dataset.sleep.length).toBe(30);
    expect(dataset.growth.length).toBeGreaterThan(0);
    expect(dataset.symptoms.length).toBeGreaterThan(0);
    expect(dataset.documents.length).toBe(5);
  });

  it("stays fully deterministic end to end", () => {
    expect(generateMockDataset({ endsOn: ENDS_ON, days: 14 })).toEqual(
      generateMockDataset({ endsOn: ENDS_ON, days: 14 }),
    );
  });
});

describe("generateMockIntradayVitals", () => {
  it("is deterministic per day and differs between days", () => {
    expect(generateMockIntradayVitals({ on: ENDS_ON })).toEqual(
      generateMockIntradayVitals({ on: ENDS_ON }),
    );
    expect(generateMockIntradayVitals({ on: ENDS_ON })).not.toEqual(
      generateMockIntradayVitals({ on: "2026-07-25" }),
    );
  });

  it("samples every three hours from 06:00 in ascending order", () => {
    const readings = generateMockIntradayVitals({ on: ENDS_ON });
    expect(readings.length).toBeGreaterThanOrEqual(6);
    expect(readings[0]!.hour).toBe(6);
    const hours = readings.map((r) => r.hour);
    expect([...hours].sort((a, b) => a - b)).toEqual(hours);
    for (const r of readings) {
      expect(r.at.startsWith(`${ENDS_ON}T`)).toBe(true);
    }
  });

  it("honours a custom interval", () => {
    const readings = generateMockIntradayVitals({ on: ENDS_ON, everyHours: 6 });
    expect(readings.map((r) => r.hour)).toEqual([6, 12, 18]);
  });

  it("stays inside plausible paediatric bands and labels a regulation state", () => {
    for (const r of generateMockIntradayVitals({ on: ENDS_ON })) {
      expect(r.heartRateBpm).toBeGreaterThan(60);
      expect(r.heartRateBpm).toBeLessThan(125);
      expect(r.spo2Percent).toBeGreaterThanOrEqual(96);
      expect(r.spo2Percent).toBeLessThanOrEqual(99);
      expect(r.hrvMs).toBeGreaterThan(30);
      expect(r.skinTempC).toBeGreaterThan(35.9);
      expect(r.skinTempC).toBeLessThan(37.1);
      expect(["calm", "active", "stressed"]).toContain(r.state);
    }
  });

  it("is included in the bundled dataset", () => {
    const dataset = generateMockDataset({ endsOn: ENDS_ON, days: 30 });
    expect(dataset.intraday.length).toBeGreaterThan(0);
  });
});
