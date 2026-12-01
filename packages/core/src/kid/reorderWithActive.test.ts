import { describe, expect, it } from "vitest";
import { ADULT_ACTIVE_DND_ID, reorderWithActive } from "./adultMode";

const A = "now";
const Q = ["b", "c", "d"];

describe("reorderWithActive", () => {
  it("queue card dropped on the Now picture becomes activity 1, old Now activity 2", () => {
    expect(reorderWithActive(A, Q, "c", ADULT_ACTIVE_DND_ID, "after")).toEqual({
      movedId: "c",
      beforeId: "now",
      order: ["c", "now", "b", "d"],
    });
  });

  it("Now picture dropped after a queue card: first upcoming moves up to now", () => {
    expect(reorderWithActive(A, Q, ADULT_ACTIVE_DND_ID, "c", "after")).toEqual({
      movedId: "now",
      beforeId: "d",
      order: ["b", "c", "now", "d"],
    });
  });

  it("Now picture dropped after the last card lands at the end", () => {
    expect(reorderWithActive(A, Q, ADULT_ACTIVE_DND_ID, "d", "after")).toEqual({
      movedId: "now",
      beforeId: null,
      order: ["b", "c", "d", "now"],
    });
  });

  it("dropping beside (no target) or on itself changes nothing", () => {
    expect(reorderWithActive(A, Q, ADULT_ACTIVE_DND_ID, null, "after")).toBeNull();
    expect(reorderWithActive(A, Q, ADULT_ACTIVE_DND_ID, ADULT_ACTIVE_DND_ID, "after")).toBeNull();
    expect(reorderWithActive(A, Q, "b", "b", "before")).toBeNull();
  });

  it("Now dropped before the first card is no change", () => {
    expect(reorderWithActive(A, Q, ADULT_ACTIVE_DND_ID, "b", "before")).toBeNull();
  });

  it("queue to queue keeps before/after", () => {
    expect(reorderWithActive(A, Q, "b", "d", "after")?.order).toEqual(["now", "c", "d", "b"]);
    expect(reorderWithActive(A, Q, "d", "b", "before")?.beforeId).toBe("b");
  });
});
