import { describe, expect, it } from "vitest";

import { attachKidMessages } from "./messageAttach";

const rows = [
  { id: "a", label: "Anziehen", startTime: "07:00" },
  { id: "b", label: "Auto fahren", startTime: "08:30" },
  { id: "c", label: "Schule", startTime: "09:00" },
];

const at = (hh: number, mm: number) => {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
};

describe("attachKidMessages", () => {
  it("matches by activity label", () => {
    const { before } = attachKidMessages(rows, [
      { id: "m1", label: "auto fahren", createdAt: at(8, 40) },
    ]);
    expect(before.get("b")?.map((m) => m.id)).toEqual(["m1"]);
  });

  it("falls back to the row that had started when the child spoke", () => {
    const { before } = attachKidMessages(rows, [{ id: "m2", label: null, createdAt: at(8, 45) }]);
    expect(before.get("b")?.map((m) => m.id)).toEqual(["m2"]);
  });

  it("never drops a message spoken before the first row", () => {
    const { before } = attachKidMessages(rows, [{ id: "m3", label: null, createdAt: at(5, 0) }]);
    expect(before.get("a")?.map((m) => m.id)).toEqual(["m3"]);
  });

  it("orders several messages on one row oldest first", () => {
    const { before } = attachKidMessages(rows, [
      { id: "late", label: "Schule", createdAt: at(9, 30) },
      { id: "early", label: "Schule", createdAt: at(9, 5) },
    ]);
    expect(before.get("c")?.map((m) => m.id)).toEqual(["early", "late"]);
  });

  it("returns empty maps without rows", () => {
    const attached = attachKidMessages([], [{ id: "m", label: "x", createdAt: at(9, 0) }]);
    expect(attached.before.size).toBe(0);
    expect(attached.after.size).toBe(0);
  });

  it("keeps the refusal on the vetoed card and moves the wish to the replacement", () => {
    const vetoRows = [
      { id: "a", label: "Anziehen", startTime: "08:00", vetoedAt: "2026-09-02T06:05:00Z" },
      { id: "b", label: "Baden", startTime: "08:10" },
    ];
    const { before, after } = attachKidMessages(vetoRows, [
      { id: "refuse", label: "Anziehen", kind: "refuse", createdAt: at(8, 5) },
      { id: "want", label: "Baden", kind: "want", createdAt: at(8, 6) },
    ]);
    expect(after.get("a")?.map((m) => m.id)).toEqual(["refuse"]);
    expect(before.get("b")?.map((m) => m.id)).toEqual(["want"]);
    expect(before.get("a")).toBeUndefined();
  });

  it("keeps both sentences on the vetoed card when nothing replaced it", () => {
    const vetoRows = [
      { id: "a", label: "Anziehen", startTime: "08:00", vetoedAt: "2026-09-02T06:05:00Z" },
    ];
    const { before, after } = attachKidMessages(vetoRows, [
      { id: "refuse", label: "Anziehen", kind: "refuse", createdAt: at(8, 5) },
      { id: "want", label: "Baden", kind: "want", createdAt: at(8, 6) },
    ]);
    expect(after.get("a")?.map((m) => m.id)).toEqual(["refuse", "want"]);
    expect(before.size).toBe(0);
  });
});

describe("attachKidMessages · spoken while a card was open", () => {
  it("renders an anchored sentence below the card that was running", () => {
    const { before, after } = attachKidMessages(rows, [
      { id: "talk", label: null, plannedDayItemId: "b", duringActivity: true, createdAt: at(8, 40) },
    ]);
    expect(after.get("b")?.map((m) => m.id)).toEqual(["talk"]);
    expect(before.get("b")).toBeUndefined();
  });

  it("keeps a label-matched note above the card", () => {
    const { before, after } = attachKidMessages(rows, [
      { id: "note", label: "Schule", createdAt: at(9, 5) },
    ]);
    expect(before.get("c")?.map((m) => m.id)).toEqual(["note"]);
    expect(after.get("c")).toBeUndefined();
  });

  it("mixes an anchored burst and a note on one row in the right places", () => {
    const { before, after } = attachKidMessages(rows, [
      { id: "t1", label: null, plannedDayItemId: "c", duringActivity: true, createdAt: at(9, 10) },
      { id: "t2", label: null, plannedDayItemId: "c", duringActivity: true, createdAt: at(9, 12) },
      { id: "note", label: "Schule", createdAt: at(9, 1) },
    ]);
    expect(after.get("c")?.map((m) => m.id)).toEqual(["t1", "t2"]);
    expect(before.get("c")?.map((m) => m.id)).toEqual(["note"]);
  });
});
