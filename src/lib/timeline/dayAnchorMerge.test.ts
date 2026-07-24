import { describe, expect, it } from "vitest";

import {
  buildDayAnchors,
  mergeDailyRollups,
  mergeRawSamples,
  type DailyRollupRow,
  type RawSampleRow,
} from "./dayAnchorMerge";

function rollup(
  day: string,
  metricKey: string,
  avgValue: number | null,
  sampleCount = 0,
): DailyRollupRow {
  return { day, metricKey, sampleCount, avgValue };
}

function raw(
  berlinDay: string,
  metricKey: string,
  valueNumeric: number,
  observedAt: string,
  extras: Partial<RawSampleRow> = {},
): RawSampleRow {
  return {
    id: extras.id ?? `${berlinDay}-${metricKey}-${observedAt}`,
    berlinDay,
    observedAt,
    metricKey,
    valueNumeric,
    unit: extras.unit ?? "kg",
    source: extras.source ?? null,
    originLabel: extras.originLabel ?? null,
  };
}

describe("dayAnchorMerge — rollup-only days", () => {
  it("anchors a day from a rollup with sample_count=0 but avg_value present", () => {
    // PO scenario: May 15/18/22/25 — manual entries that exist only in
    // health_observations_daily with sample_count=0.
    const rollups = [
      rollup("2026-05-15", "weight", 20.0, 0),
      rollup("2026-05-18", "weight", 19.0, 0),
      rollup("2026-05-22", "weight", 19.0, 0),
      rollup("2026-05-25", "weight", 18.9, 0),
    ];
    const out = buildDayAnchors(rollups, []);
    expect(out.map((r) => r.dayDate)).toEqual([
      "2026-05-25",
      "2026-05-22",
      "2026-05-18",
      "2026-05-15",
    ]);
    expect(out[0].metricAverages.weight).toBe(18.9);
    expect(out[0].metricPresence).toContain("weight");
    expect(out[0].hasRaw).toBe(false);
  });

  it("ignores rollup rows with sample_count=0 AND avg_value=null", () => {
    const out = mergeDailyRollups([rollup("2026-05-15", "weight", null, 0)]);
    expect(out.size).toBe(0);
  });

  it("non-tier-B keys get presence but no averages from rollups", () => {
    const out = mergeDailyRollups([rollup("2026-05-15", "spo2", 97, 0)]);
    const row = out.get("2026-05-15")!;
    expect(row.metricPresence).toContain("spo2");
    expect(row.metricAverages.spo2).toBeUndefined();
  });
});

describe("dayAnchorMerge — raw samples", () => {
  it("anchors a day from a raw sample with NO rollup and NO day_index entry", () => {
    const out = buildDayAnchors(
      [],
      [
        raw("2026-05-20", "weight", 18.7, "2026-05-20T08:00:00Z", {
          id: "raw-1",
          source: "manual_ui",
        }),
      ],
    );
    expect(out).toHaveLength(1);
    const row = out[0];
    expect(row.dayDate).toBe("2026-05-20");
    expect(row.hasRaw).toBe(true);
    expect(row.healthCount).toBe(1);
    expect(row.metricAverages.weight).toBe(18.7);
    expect(row.metricPresence).toContain("weight");
    expect(row.metricSamples.weight).toHaveLength(1);
    expect(row.metricSamples.weight[0].source).toBe("manual_ui");
  });

  it("raw latest value WINS over a stale rollup average for slow clinical metrics", () => {
    // Rollup says 18.4, but a raw sample from later in the day says 18.9.
    // Raw must override so chip + drawer agree.
    const out = buildDayAnchors(
      [rollup("2026-05-28", "weight", 18.4, 0)],
      [
        raw("2026-05-28", "weight", 18.45, "2026-05-28T06:00:00Z", { id: "a" }),
        raw("2026-05-28", "weight", 18.9, "2026-05-28T18:00:00Z", { id: "b" }),
      ],
    );
    expect(out).toHaveLength(1);
    expect(out[0].metricAverages.weight).toBe(18.9);
    expect(out[0].metricSamples.weight).toHaveLength(2);
  });

  it("preserves rollup averages on days that have no raw sample", () => {
    const merged = mergeRawSamples(
      mergeDailyRollups([
        rollup("2026-05-15", "weight", 20.0, 0),
        rollup("2026-05-28", "weight", 18.4, 0),
      ]),
      [raw("2026-05-28", "weight", 18.9, "2026-05-28T18:00:00Z")],
    );
    expect(merged.get("2026-05-15")!.metricAverages.weight).toBe(20.0);
    expect(merged.get("2026-05-15")!.hasRaw).toBe(false);
    expect(merged.get("2026-05-28")!.metricAverages.weight).toBe(18.9);
    expect(merged.get("2026-05-28")!.hasRaw).toBe(true);
  });

  it("health count reflects raw sample count, not rollup", () => {
    const out = buildDayAnchors(
      [rollup("2026-05-28", "weight", 18.4, 0)],
      [
        raw("2026-05-28", "weight", 18.4, "2026-05-28T08:00:00Z", { id: "a" }),
        raw("2026-05-28", "weight", 18.7, "2026-05-28T14:00:00Z", { id: "b" }),
        raw("2026-05-28", "weight", 18.9, "2026-05-28T20:00:00Z", { id: "c" }),
      ],
    );
    expect(out[0].healthCount).toBe(3);
  });
});

describe("dayAnchorMerge — mixed PO scenario regression", () => {
  it("brings back May 15/18/22/25 while keeping raw provenance on May 26/27/28", () => {
    const out = buildDayAnchors(
      [
        rollup("2026-05-15", "weight", 20.0, 0),
        rollup("2026-05-18", "weight", 19.0, 0),
        rollup("2026-05-22", "weight", 19.0, 0),
        rollup("2026-05-25", "weight", 18.9, 0),
        rollup("2026-05-26", "weight", 19.8, 0), // stale
        rollup("2026-05-27", "weight", null, 0), // no rollup value
        rollup("2026-05-28", "weight", 18.45, 0),
      ],
      [
        raw("2026-05-26", "weight", 18.5, "2026-05-26T19:00:00Z", { source: "manual_ui" }),
        raw("2026-05-27", "weight", 18.4, "2026-05-27T07:00:00Z", { source: "manual_ui" }),
        raw("2026-05-28", "weight", 18.45, "2026-05-28T06:00:00Z", { source: "manual_ui" }),
      ],
    );
    const dates = out.map((r) => r.dayDate);
    // All 7 days must be present — no quiet-day collapse.
    expect(dates).toEqual([
      "2026-05-28",
      "2026-05-27",
      "2026-05-26",
      "2026-05-25",
      "2026-05-22",
      "2026-05-18",
      "2026-05-15",
    ]);
    // Rollup-only days have value but no raw samples → no provenance chips.
    const may15 = out.find((r) => r.dayDate === "2026-05-15")!;
    expect(may15.metricAverages.weight).toBe(20.0);
    expect(may15.metricSamples.weight ?? []).toHaveLength(0);
    expect(may15.hasRaw).toBe(false);
    // Raw days carry provenance and raw-wins values.
    const may26 = out.find((r) => r.dayDate === "2026-05-26")!;
    expect(may26.metricAverages.weight).toBe(18.5); // raw overrides 19.8 rollup
    expect(may26.metricSamples.weight[0].source).toBe("manual_ui");
    expect(may26.hasRaw).toBe(true);
  });
});
