import { describe, expect, it } from "vitest";

import type { PlannerQueueItem } from "@/types/elija";

import { filterOpenKidQueue, normalizeOpenQueue } from "./filterOpenKidQueue";

const item = (id: string, extra: Partial<PlannerQueueItem> = {}): PlannerQueueItem =>
  ({ id, status: "later", parentItemId: null, position: 0, ...extra }) as PlannerQueueItem;

describe("filterOpenKidQueue", () => {
  it("hides open steps of a completed routine", () => {
    const out = filterOpenKidQueue([
      item("routine", { status: "completed" }),
      item("step", { parentItemId: "routine" }),
      item("next"),
    ]);
    expect(out.map((i) => i.id)).toEqual(["next"]);
  });

  it("keeps steps of an open routine", () => {
    const out = filterOpenKidQueue([item("routine"), item("step", { parentItemId: "routine" })]);
    expect(out.map((i) => i.id)).toEqual(["routine", "step"]);
  });
  it("finishing one flat routine activity never hides its siblings", () => {
    const routineOrigin = { name: "Schule", symbol: "School", color: "blue", instanceId: "same" };
    const out = normalizeOpenQueue([
      item("car-out", { position: 0, status: "completed", routineOrigin }),
      item("school", { position: 10, routineOrigin }),
      item("car-back", { position: 20, routineOrigin }),
    ]);
    expect(out.map((row) => row.id)).toEqual(["school", "car-back"]);
    expect(out[0]?.status).toBe("active");
  });
});

describe("normalizeOpenQueue (server shaping for Kid View + Live pill)", () => {
  // Exact 2026-10-06 family day: Morgen Routine done, steps re-added open
  // afterwards, iPad Zeit is the parent's Now.
  const day = [
    item("aufstehen", { position: 0, status: "completed" }),
    item("morgen", { position: 10, status: "completed", isRoutine: true }),
    item("anziehen1", { position: 0, status: "completed", parentItemId: "morgen" }),
    item("haende", { position: 10, parentItemId: "morgen" }),
    item("klo", { position: 20, parentItemId: "morgen" }),
    item("gesicht", { position: 30, parentItemId: "morgen" }),
    item("anziehen2", { position: 40, parentItemId: "morgen" }),
    item("kinetic", { position: 50, status: "completed" }),
    item("ipad", { position: 60 }),
    item("musik", { position: 70 }),
  ];

  it("starts the child's queue with the parent's Now, not a step of a done routine", () => {
    const out = normalizeOpenQueue(day);
    expect(out[0]?.id).toBe("ipad");
    expect(out[0]?.status).toBe("active");
    expect(out.map((i) => i.id)).toEqual(["ipad", "musik"]);
  });

  it("treats a vetoed routine like a done one", () => {
    const out = normalizeOpenQueue([
      item("abend", { position: 0, vetoedAt: "2026-10-06T18:00:00Z", isRoutine: true }),
      item("zaehne", { position: 0, parentItemId: "abend" }),
      item("bett", { position: 10 }),
    ]);
    expect(out.map((i) => i.id)).toEqual(["bett"]);
  });

  it("is independent of input order", () => {
    expect(normalizeOpenQueue([...day].reverse())[0]?.id).toBe("ipad");
  });
});
