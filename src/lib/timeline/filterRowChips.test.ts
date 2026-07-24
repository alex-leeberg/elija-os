import { describe, expect, it } from "vitest";

import {
  buildRowChips,
  numericValueFor,
  type RowChipTagDef,
} from "./filterRowChips";

const defs = new Map<string, RowChipTagDef>([
  ["weight", { label: "Weight", kind: "numeric", unit: "kg", step: 1 }],
  ["mood", { label: "Mood", kind: "numeric", step: 1 }],
  ["sleep", { label: "Sleep", kind: "numeric", unit: "h", step: 1 }],
  ["heart_rate", { label: "Heart rate", kind: "numeric", unit: "bpm", step: 1 }],
  ["meltdown", { label: "Meltdown", kind: "boolean" }],
  ["birthday", { label: "birthday", kind: "concept" }],
]);

const baseRow = {
  dominantTags: ["birthday"],
  moodAvg: 7,
  sleepAvg: 9,
  metricAverages: { weight: 15.23, heart_rate: 88 },
};

describe("filterRowChips", () => {
  it("formats weight with one decimal + unit", () => {
    const chips = buildRowChips(["weight"], baseRow, defs);
    expect(chips).toEqual([
      { id: "weight", key: "weight", label: "Weight", kind: "numeric", valueText: "15.2 kg" },
    ]);
  });

  it("formats heart_rate as integer + unit", () => {
    const chips = buildRowChips(["heart_rate"], baseRow, defs);
    expect(chips[0].valueText).toBe("88 bpm");
  });

  it("uses moodAvg/sleepAvg for tier-A metrics", () => {
    expect(numericValueFor("mood", baseRow)).toBe(7);
    expect(numericValueFor("sleep", baseRow)).toBe(9);
    const chips = buildRowChips(["sleep"], baseRow, defs);
    expect(chips[0].valueText).toBe("9.0 h");
  });

  it("returns valueText:null when metric absent", () => {
    const chips = buildRowChips(
      ["weight"],
      { ...baseRow, metricAverages: {} },
      defs,
    );
    expect(chips[0].valueText).toBeNull();
  });

  it("renders boolean + concept chips without value", () => {
    const chips = buildRowChips(["meltdown", "birthday"], baseRow, defs);
    expect(chips.map((c) => c.kind)).toEqual(["boolean", "concept"]);
    expect(chips.every((c) => c.valueText === null)).toBe(true);
  });

  it("falls back to id when tag definition is missing", () => {
    const chips = buildRowChips(["unknown"], baseRow, new Map());
    expect(chips[0]).toMatchObject({ id: "unknown", label: "unknown", kind: "concept" });
  });

  it("deduplicates repeated ids", () => {
    const chips = buildRowChips(["weight", "weight"], baseRow, defs);
    expect(chips.length).toBe(1);
  });

  it("renders one chip per sample when metricSamples is present, time-ordered", () => {
    const row = {
      ...baseRow,
      metricSamples: {
        weight: [
          { id: "b", observedAt: "2026-05-26T14:00:00.000Z", valueNumeric: 15.4, unit: "kg" },
          { id: "a", observedAt: "2026-05-26T08:00:00.000Z", valueNumeric: 15.1, unit: "kg" },
        ],
      },
    };
    const chips = buildRowChips(["weight"], row, defs);
    expect(chips.length).toBe(2);
    expect(chips[0]).toMatchObject({ key: "weight:a", valueText: "15.1 kg" });
    expect(chips[1]).toMatchObject({ key: "weight:b", valueText: "15.4 kg" });
  });

  it("falls back to averages when metricSamples bucket is empty", () => {
    const row = { ...baseRow, metricSamples: { weight: [] } };
    const chips = buildRowChips(["weight"], row, defs);
    expect(chips.length).toBe(1);
    expect(chips[0].valueText).toBe("15.2 kg");
  });

  /* Phase 1.3 Hotfix — chip fallback resilience. */
  it("hotfix: samples undefined but synthesised average present → renders value", () => {
    const row = {
      dominantTags: [],
      moodAvg: null,
      sleepAvg: null,
      metricAverages: { weight: 18.8 },
    };
    const chips = buildRowChips(["weight"], row, defs);
    expect(chips.length).toBe(1);
    expect(chips[0].valueText).toBe("18.8 kg");
  });

  it("hotfix: only renders '—' when BOTH samples and averages are absent", () => {
    const row = {
      dominantTags: [],
      moodAvg: null,
      sleepAvg: null,
      metricAverages: {},
      metricSamples: {},
    };
    const chips = buildRowChips(["weight"], row, defs);
    expect(chips.length).toBe(1);
    expect(chips[0].valueText).toBeNull();
  });

  /* Phase 2 — provenance flows through buildRowChips for sample-backed chips. */
  it("propagates source + originLabel from each sample onto the chip", () => {
    const row = {
      dominantTags: [],
      moodAvg: null,
      sleepAvg: null,
      metricAverages: {},
      metricSamples: {
        weight: [
          {
            id: "a",
            observedAt: "2026-04-28T09:00:00.000Z",
            valueNumeric: 18.8,
            unit: "kg",
            source: "ocr_drive",
            originLabel: "Klinikum Josephinum",
          },
          {
            id: "b",
            observedAt: "2026-04-29T18:00:00.000Z",
            valueNumeric: 19.0,
            unit: "kg",
            source: "manual_ui",
            originLabel: null,
          },
        ],
      },
    };
    const chips = buildRowChips(["weight"], row, defs);
    expect(chips).toHaveLength(2);
    expect(chips[0]).toMatchObject({
      valueText: "18.8 kg",
      source: "ocr_drive",
      originLabel: "Klinikum Josephinum",
    });
    expect(chips[1]).toMatchObject({
      valueText: "19.0 kg",
      source: "manual_ui",
      originLabel: null,
    });
  });
});
