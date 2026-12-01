import { describe, expect, it } from "vitest";
import { bowelKeyToStep, bowelStepToKey } from "./bowel";

describe("bowel tiles", () => {
  it("maps the three tiles to stable keys", () => {
    expect(bowelStepToKey(1)).toBe("pee");
    expect(bowelStepToKey(2)).toBe("poop");
    expect(bowelStepToKey(3)).toBe("both");
  });
  it("refuses unknown steps", () => {
    expect(bowelStepToKey(0)).toBeNull();
    expect(bowelStepToKey(4)).toBeNull();
    expect(bowelStepToKey(null)).toBeNull();
  });
  it("reads the step back from a stored key", () => {
    expect(bowelKeyToStep("poop")).toBe(2);
    expect(bowelKeyToStep("normal")).toBeNull();
  });
});
