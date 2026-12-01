import { describe, expect, it } from "vitest";

import { summarizeFunnel, type FunnelRow } from "./funnelSummary";

const NOW = "2026-08-28T12:00:00.000Z";

function row(overrides: Partial<FunnelRow> & { familyId: string }): FunnelRow {
  return {
    familyName: null,
    email: null,
    paidAt: "2026-08-28T11:00:00.000Z",
    currentStep: "child",
    completedSteps: ["welcome", "billing"],
    skippedSteps: [],
    completedAt: null,
    ...overrides,
  };
}

describe("summarizeFunnel", () => {
  it("reports where an unfinished buyer stands", () => {
    const { entries, totals } = summarizeFunnel([row({ familyId: "a" })], NOW);
    expect(entries[0]!.step).toBe("child");
    expect(entries[0]!.isComplete).toBe(false);
    expect(entries[0]!.stalled).toBe(false);
    expect(totals).toEqual({ paid: 1, completed: 1 - 1, inProgress: 1, stalled: 0 });
  });

  it("flags a paid family that has not finished within a day", () => {
    const { entries, totals } = summarizeFunnel(
      [row({ familyId: "a", paidAt: "2026-08-26T12:00:00.000Z" })],
      NOW,
    );
    expect(entries[0]!.stalled).toBe(true);
    expect(entries[0]!.hoursSincePaid).toBe(48);
    expect(totals.stalled).toBe(1);
  });

  it("counts finished setups as complete and never stalled", () => {
    const { entries, totals } = summarizeFunnel(
      [
        row({
          familyId: "a",
          paidAt: "2026-08-01T12:00:00.000Z",
          completedAt: "2026-08-01T12:30:00.000Z",
        }),
      ],
      NOW,
    );
    expect(entries[0]!.isComplete).toBe(true);
    expect(entries[0]!.percent).toBe(100);
    expect(totals).toEqual({ paid: 1, completed: 1, inProgress: 0, stalled: 0 });
  });

  it("puts stalled families first", () => {
    const { entries } = summarizeFunnel(
      [
        row({ familyId: "fresh" }),
        row({ familyId: "stuck", paidAt: "2026-08-20T12:00:00.000Z" }),
      ],
      NOW,
    );
    expect(entries.map((entry) => entry.familyId)).toEqual(["stuck", "fresh"]);
  });

  it("tolerates a missing purchase date", () => {
    const { entries } = summarizeFunnel([row({ familyId: "a", paidAt: null })], NOW);
    expect(entries[0]!.hoursSincePaid).toBeNull();
    expect(entries[0]!.stalled).toBe(false);
  });
});
