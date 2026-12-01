import { describe, expect, it } from "vitest";
import { promisesFulfilledByNow, type WishPromise } from "./wishPromise";
const base = { id: "p1", conceptId: "swim", label: "Schwimmbad", status: "active" } as unknown as WishPromise;
describe("promisesFulfilledByNow", () => {
  it("closes today's promise when its activity is now", () => {
    expect(promisesFulfilledByNow([{ ...base, kind: "day", targetDate: "2026-11-11" } as WishPromise], { conceptId: "swim" }, "2026-11-11")).toHaveLength(1);
  });
  it("keeps a promise for another day", () => {
    expect(promisesFulfilledByNow([{ ...base, kind: "day", targetDate: "2026-11-12" } as WishPromise], { conceptId: "swim" }, "2026-11-11")).toHaveLength(0);
  });
  it("keeps it when another activity is now", () => {
    expect(promisesFulfilledByNow([{ ...base, kind: "timer" } as WishPromise], { conceptId: "bake" }, "2026-11-11")).toHaveLength(0);
  });
});
