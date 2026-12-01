import { describe, expect, it } from "vitest";

import { attachKidMessages } from "./messageAttach";

const at = (hh: number, mm: number) => {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};

/**
 * The canonical anchor is the planned item id. Labels repeat ("Spaziergang"
 * twice a day), ids never do — so the id must win over every heuristic.
 */
describe("attachKidMessages — id anchoring", () => {
  const rows = [
    { id: "walk-morning", label: "Spaziergang", startTime: "08:00" },
    { id: "walk-evening", label: "Spaziergang", startTime: "18:00" },
  ];

  it("pins a message to the exact row id, not the first matching label", () => {
    const { before } = attachKidMessages(rows, [
      {
        id: "m1",
        label: "Spaziergang",
        createdAt: at(18, 5),
        plannedDayItemId: "walk-evening",
      },
    ]);
    expect(before.get("walk-evening")?.map((m) => m.id)).toEqual(["m1"]);
    expect(before.get("walk-morning")).toBeUndefined();
  });

  it("falls back to the label when the anchor row is not on screen", () => {
    const { before } = attachKidMessages(rows, [
      { id: "m2", label: "Spaziergang", createdAt: at(8, 5), plannedDayItemId: "gone" },
    ]);
    expect(before.get("walk-morning")?.map((m) => m.id)).toEqual(["m2"]);
  });

  it("keeps refusal at the veto card and moves the wish onto the chosen row", () => {
    const episode = [
      { id: "vetoed", label: "Spaziergang", startTime: "18:00", vetoedAt: at(18, 1) },
      { id: "chosen", label: "Fangen spielen", startTime: "18:00" },
    ];
    const { before, after } = attachKidMessages(episode, [
      {
        id: "refuse",
        kind: "refuse",
        label: "Spaziergang",
        createdAt: at(18, 1),
        plannedDayItemId: "vetoed",
      },
      {
        id: "want",
        kind: "want",
        label: "Fangen spielen",
        createdAt: at(18, 1),
        plannedDayItemId: "chosen",
      },
    ]);
    expect(after.get("vetoed")?.map((m) => m.id)).toEqual(["refuse"]);
    expect(before.get("chosen")?.map((m) => m.id)).toEqual(["want"]);
  });
});

describe("fallback without an anchor", () => {
  it("prefers the card that was still open, not one already ticked off", () => {
    const rows = [
      { id: "r1", label: "Frühstück", startTime: "08:00", completedAt: "2026-09-09T08:20:00" },
      { id: "r2", label: "Spielen", startTime: "08:30", completedAt: null },
    ];
    const { before, after } = attachKidMessages(rows, [
      { id: "m1", label: "Pizza", createdAt: "2026-09-09T08:40:00", kind: "want" },
    ]);
    const all = [...(before.get("r2") ?? []), ...(after.get("r2") ?? [])];
    expect(all.map((m) => m.id)).toEqual(["m1"]);
  });
});

describe("routine steps", () => {
  it("shows a sentence spoken during a routine step at the routine card", () => {
    const { after } = attachKidMessages(
      [
        { id: "routine", label: "Abend Routine", startTime: "20:30" },
        { id: "step", label: "Pyjama anziehen", parentItemId: "routine" },
        { id: "bett", label: "Bett", startTime: "21:00" },
      ],
      [{ id: "m", label: "kuscheln", createdAt: "2026-11-10T20:35:00Z", plannedDayItemId: "step", duringActivity: true }],
    );
    expect(after.get("routine")?.map((m) => m.id)).toEqual(["m"]);
  });
});
