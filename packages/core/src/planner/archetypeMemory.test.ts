import { describe, expect, it } from "vitest";

import {
  AUTO_UPDATE_THRESHOLDS,
  detectTemplateDrift,
  reachedBehindWindow,
  selectArchetypeDays,
  templateAdherence,
  type ObservedDay,
  type ObservedDayItem,
} from "./templateAutoUpdate";

const TODAY = "2026-11-19"; // Thursday
const standard = AUTO_UPDATE_THRESHOLDS.standard;

const row = (conceptId: string, position: number, extra: Partial<ObservedDayItem> = {}): ObservedDayItem => ({
  conceptId, label: conceptId, source: "template", isDeleted: false, removedByParent: false, position, ...extra,
});
/** School Thursday where the family added "diaper" right after "garden". */
const thursday = (date: string): ObservedDay => ({
  date,
  items: [row("wake", 0), row("garden", 1), row("diaper", 2, { source: "manual" }), row("dinner", 3)],
});
const template = [
  { id: "t1", conceptId: "wake", label: "wake", position: 0 },
  { id: "t2", conceptId: "garden", label: "garden", position: 1 },
  { id: "t3", conceptId: "dinner", label: "dinner", position: 2 },
];

describe("archetype memory (same weekday + same day kind)", () => {
  // Autumn holidays on Oct 22 + Oct 29: those Thursdays belong to the holiday template.
  const schoolThursdays = ["2026-11-12", "2026-11-05", "2026-10-15", "2026-10-08", "2026-10-01"].map(thursday);

  it("reaches behind the holidays until it has the last 4 school Thursdays", () => {
    const picked = selectArchetypeDays(schoolThursdays, TODAY, standard);
    expect(picked.map((d) => d.date)).toEqual(["2026-11-12", "2026-11-05", "2026-10-15", "2026-10-08"]);
    expect(reachedBehindWindow(picked, TODAY, standard.windowDays)).toBe(true);
  });

  it("finds the pattern that the plain four-week window missed", () => {
    const windowOnly = schoolThursdays.filter((d) => d.date >= "2026-10-22");
    expect(detectTemplateDrift({ items: template, days: windowOnly, mode: "standard" })).toBeNull();
    const drift = detectTemplateDrift({ items: template, days: selectArchetypeDays(schoolThursdays, TODAY, standard), mode: "standard" });
    expect(drift?.added.map((a) => [a.conceptId, a.afterConceptId])).toEqual([["diaper", "garden"]]);
    expect(drift?.daysSeen).toBe(4);
  });

  it("keeps a normal school month exactly as before (no older day added)", () => {
    const month = ["2026-11-12", "2026-11-05", "2026-10-29", "2026-10-22", "2026-10-15"].map(thursday);
    const picked = selectArchetypeDays(month, TODAY, standard);
    expect(picked.map((d) => d.date)).toEqual(["2026-11-12", "2026-11-05", "2026-10-29", "2026-10-22"]);
    expect(reachedBehindWindow(picked, TODAY, standard.windowDays)).toBe(false);
  });

  it("a general everyday template keeps the whole month", () => {
    const daily = Array.from({ length: 20 }, (_, i) => thursday(`2026-11-${String(18 - i).padStart(2, "0")}`).date)
      .filter((date) => date >= "2026-10-22")
      .map((date) => ({ date }));
    expect(selectArchetypeDays(daily, TODAY, standard)).toHaveLength(daily.length);
  });

  it("never looks further back than four months, and never at today", () => {
    const days = [{ date: TODAY }, { date: "2026-07-16" }, { date: "2026-07-23" }, { date: "2026-11-12" }];
    expect(selectArchetypeDays(days, TODAY, standard).map((d) => d.date)).toEqual(["2026-11-12", "2026-07-23"]);
  });
});

describe("templateAdherence", () => {
  it("counts parent deletions and child refusals, not additions", () => {
    const days: ObservedDay[] = [
      { date: "a", items: [row("wake", 0), row("garden", 1, { isDeleted: true, removedByParent: true }), row("dinner", 2), row("extra", 3, { source: "manual" })] },
      { date: "b", items: [row("wake", 0), row("garden", 1, { vetoedByChild: true }), row("dinner", 2)] },
    ];
    expect(templateAdherence(days)).toBeCloseTo(4 / 6);
  });
  it("is unknown without template steps", () => {
    expect(templateAdherence([{ date: "a", items: [row("x", 0, { source: "manual" })] }])).toBeNull();
  });
});
