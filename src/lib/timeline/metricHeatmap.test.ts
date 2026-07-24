import { describe, expect, it } from "vitest";

import { buildMetricHeatmap, shadeForStep } from "./metricHeatmap";

describe("metricHeatmap", () => {
  it("returns null when fewer than 2 days have the metric", () => {
    expect(
      buildMetricHeatmap(
        [
          { dayDate: "2026-01-01", metricAverages: { weight: 15 } },
          { dayDate: "2026-01-02", metricAverages: {} },
        ],
        "weight",
      ),
    ).toBeNull();
    expect(buildMetricHeatmap([], "weight")).toBeNull();
  });

  it("returns null when all values are equal", () => {
    expect(
      buildMetricHeatmap(
        [
          { dayDate: "a", metricAverages: { w: 10 } },
          { dayDate: "b", metricAverages: { w: 10 } },
        ],
        "w",
      ),
    ).toBeNull();
  });

  it("buckets values into 5 steps min→max", () => {
    const days = [
      { dayDate: "low", metricAverages: { w: 10 } },
      { dayDate: "mid", metricAverages: { w: 15 } },
      { dayDate: "high", metricAverages: { w: 20 } },
    ];
    const map = buildMetricHeatmap(days, "w")!;
    expect(map.low.step).toBe(0);
    expect(map.high.step).toBe(4);
    expect(map.mid.step).toBeGreaterThanOrEqual(2);
    expect(map.mid.step).toBeLessThanOrEqual(3);
  });

  it("ignores non-finite/missing values silently", () => {
    const map = buildMetricHeatmap(
      [
        { dayDate: "a", metricAverages: { w: 10 } },
        { dayDate: "b", metricAverages: { w: Number.NaN } },
        { dayDate: "c", metricAverages: { w: 20 } },
      ],
      "w",
    )!;
    expect(map.a).toBeDefined();
    expect(map.b).toBeUndefined();
    expect(map.c).toBeDefined();
  });

  it("shadeForStep emits valid oklch and bumps fgOnDark at step >=3", () => {
    expect(shadeForStep(0).bg).toMatch(/^oklch\(/);
    expect(shadeForStep(0).fgOnDark).toBe(false);
    expect(shadeForStep(4).fgOnDark).toBe(true);
  });

  it("PO scenario [18.5, 19.0]: higher value renders darker (lower L)", () => {
    const map = buildMetricHeatmap(
      [
        { dayDate: "d1", metricAverages: { weight: 18.5 } },
        { dayDate: "d2", metricAverages: { weight: 19.0 } },
      ],
      "weight",
    )!;
    expect(map.d1.step).toBeLessThan(map.d2.step);
    const lOf = (bg: string) => Number(bg.match(/oklch\(([\d.]+)/)![1]);
    expect(lOf(map.d1.bg)).toBeGreaterThan(lOf(map.d2.bg));
  });

  it("monotonic L across a realistic 1-year weight series", () => {
    const series = [16.2, 16.8, 17.4, 18.1, 18.5, 19.0, 19.6, 20.3];
    const days = series.map((v, i) => ({
      dayDate: `d${i}`,
      metricAverages: { weight: v },
    }));
    const map = buildMetricHeatmap(days, "weight")!;
    const lOf = (bg: string) => Number(bg.match(/oklch\(([\d.]+)/)![1]);
    let prevL = Infinity;
    for (let i = 0; i < series.length; i++) {
      const L = lOf(map[`d${i}`].bg);
      expect(L).toBeLessThanOrEqual(prevL);
      prevL = L;
    }
  });

  describe("fromDayDate window scoping", () => {
    it("excludes days before fromDayDate from min/max AND from output map", () => {
      const days = [
        { dayDate: "2020-01-01", metricAverages: { weight: 3 } }, // out
        { dayDate: "2025-05-01", metricAverages: { weight: 16 } },
        { dayDate: "2025-09-01", metricAverages: { weight: 18.4 } },
        { dayDate: "2026-01-01", metricAverages: { weight: 19 } },
        { dayDate: "2026-05-01", metricAverages: { weight: 20 } },
      ];
      const map = buildMetricHeatmap(days, "weight", { fromDayDate: "2025-01-01" })!;
      expect(map["2020-01-01"]).toBeUndefined();
      expect(map["2025-05-01"].step).toBe(0);
      expect(map["2026-05-01"].step).toBe(4);
      const lOf = (bg: string) => Number(bg.match(/oklch\(([\d.]+)/)![1]);
      expect(map["2025-09-01"].step).toBeLessThan(map["2026-05-01"].step);
      expect(lOf(map["2025-09-01"].bg)).toBeGreaterThan(lOf(map["2026-05-01"].bg) + 0.05);
    });

    it("omitting fromDayDate preserves legacy global-min/max behaviour", () => {
      const days = [
        { dayDate: "2020-01-01", metricAverages: { weight: 3 } },
        { dayDate: "2026-05-01", metricAverages: { weight: 20 } },
        { dayDate: "2026-06-01", metricAverages: { weight: 20.5 } },
      ];
      const map = buildMetricHeatmap(days, "weight")!;
      expect(map["2020-01-01"].step).toBe(0);
      expect(map["2026-06-01"].step).toBe(4);
    });

    it("PO 1Y scenario: weight 18.4 and 20.0 visibly differ when scoped", () => {
      const days = [
        { dayDate: "2020-01-01", metricAverages: { weight: 3 } },
        { dayDate: "2025-06-01", metricAverages: { weight: 17.5 } },
        { dayDate: "2025-12-01", metricAverages: { weight: 18.4 } },
        { dayDate: "2026-05-01", metricAverages: { weight: 20.0 } },
      ];
      const scoped = buildMetricHeatmap(days, "weight", { fromDayDate: "2025-05-01" })!;
      expect(scoped["2025-12-01"].step).not.toBe(scoped["2026-05-01"].step);
    });
  });
});
