import { describe, expect, it } from "vitest";
import { resolveItemDisplay, withOverrideFields } from "./itemDisplay";
import { applyTemplateSafe } from "./dayReplanGuard";

const concept = { label: "Spielen im Garten", energy_step_v2: "charge2", version: 4 };

describe("resolveItemDisplay", () => {
  it("open rows follow the current activity, not the stored copy", () => {
    const d = resolveItemDisplay({ label: "Garten" }, concept);
    expect(d.label).toBe("Spielen im Garten");
    expect(d.energyStepOverride).toBeNull();
    expect(d.source).toBe("concept");
  });

  it("a deliberate override beats the activity", () => {
    const metadata = withOverrideFields({}, ["label", "energy"]);
    const d = resolveItemDisplay({ label: "Sara Kleinschild", energy_step_v2: "drain1", metadata }, concept);
    expect(d.label).toBe("Sara Kleinschild");
    expect(d.energyStepOverride).toBe("drain1");
    expect(d.source).toBe("override");
  });

  it("history keeps the snapshot energy and flags an older version", () => {
    const d = resolveItemDisplay(
      {
        label: "Garten",
        completed_at: "2026-10-08T08:00:00Z",
        metadata: { history_snapshot: { label: "Garten alt", energy_step_v2: "drain2", concept_version: 2 } },
      },
      concept,
    );
    expect(d.energyStepOverride).toBe("drain2");
    expect(d.isOlderVersion).toBe(true);
  });

  it("a finished routine keeps its own name, not its linked activity's", () => {
    const d = resolveItemDisplay(
      {
        label: "Morgen Routine",
        completed_at: "2026-10-29T08:00:00Z",
        metadata: { history_snapshot: { label: "Abend Routine" } },
      },
      { label: "Abend Routine", version: 1 },
    );
    expect(d.label).toBe("Morgen Routine");
  });

  it("a finished activity keeps its own day name", () => {
    const d = resolveItemDisplay(
      {
        label: "Sara Kleinschild",
        completed_at: "2026-10-29T08:00:00Z",
        metadata: { history_snapshot: { label: "Entlastung" } },
      },
      { label: "Entlastung", version: 1 },
    );
    expect(d.label).toBe("Sara Kleinschild");
  });

  it("legacy history without snapshot keeps its stored copy", () => {
    const d = resolveItemDisplay({ label: "Garten", child_vetoed_at: "2026-10-08T08:00:00Z" }, concept);
    expect(d.label).toBe("Garten");
    expect(d.source).toBe("copy");
  });
});

describe("today changes only from now on", () => {
  it("keeps finished rows locked when a template is applied today", () => {
    const now = new Date("2026-10-08T10:00:00+02:00");
    const res = applyTemplateSafe(
      [
        { id: "past", startTime: "08:00", endTime: "09:00" },
        { id: "later", startTime: "13:00", endTime: "14:00" },
      ],
      [{ id: "t", startTime: "07:00", endTime: "07:30" }],
      { dayDate: "2026-10-08", now },
    );
    expect(res.preserved.map((r) => r.id)).toEqual(["past"]);
    expect(res.toInsert[0].startTime).toBe("10:00");
  });
});
