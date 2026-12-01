import { describe, expect, it } from "vitest";

import { forecastForRow, labelForRow, pickPredictionRowId, predictionPhaseForRows } from "./scrollPrediction";

describe("pickPredictionRowId", () => {
  const rows = [
    { id: "a", top: -120 },
    { id: "b", top: 40 },
    { id: "c", top: 300 },
  ];

  it("picks the last row that already reached the toolbox line", () => {
    expect(pickPredictionRowId(rows, 100)).toBe("b");
  });

  it("returns null when no row reached the line yet", () => {
    expect(pickPredictionRowId([{ id: "a", top: 500 }], 100)).toBeNull();
  });

  it("reacts as soon as the top edge touches the line", () => {
    expect(pickPredictionRowId([{ id: "a", top: 100 }], 100)).toBe("a");
    expect(pickPredictionRowId([{ id: "a", top: 101 }], 100)).toBeNull();
  });

  it("handles an empty plan", () => {
    expect(pickPredictionRowId([], 100)).toBeNull();
  });
});

describe("predictionPhaseForRows", () => {
  const rows = [
    { id: "past", top: 20, phase: "earlier" as const },
    { id: "now", top: 120, phase: "now" as const },
    { id: "future", top: 240, phase: "forecast" as const },
  ];

  it("uses the phase of the same row that drives the forecast", () => {
    expect(predictionPhaseForRows(rows, 80)).toBe("earlier");
    expect(predictionPhaseForRows(rows, 160)).toBe("now");
    expect(predictionPhaseForRows(rows, 300)).toBe("forecast");
  });

  it("switches exactly at a row edge, not before", () => {
    expect(predictionPhaseForRows(rows, 119)).toBe("earlier");
    expect(predictionPhaseForRows(rows, 120)).toBe("now");
  });

  it("defaults to now before any row reaches the boundary", () => {
    expect(predictionPhaseForRows(rows, 0)).toBe("now");
  });
});

describe("forecastForRow", () => {
  const items = [
    { id: "a", charge: 80, label: "Frühstück" },
    { id: "b", charge: 55, label: "Schule" },
  ];

  it("uses the driving row's projected charge", () => {
    expect(forecastForRow(items, "b", 20)).toBe(55);
  });

  it("uses completed rows too — the live day starts with done work", () => {
    expect(forecastForRow(items, "a", 20)).toBe(80);
  });

  it("falls back to the end of day without a driving row", () => {
    expect(forecastForRow(items, null, 20)).toBe(20);
    expect(forecastForRow(items, "missing", 20)).toBe(20);
  });

  it("exposes the driving row's label", () => {
    expect(labelForRow(items, "b")).toBe("Schule");
    expect(labelForRow(items, null)).toBeNull();
  });
});
