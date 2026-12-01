import { describe, expect, it } from "vitest";
import { readRoutineOrigin } from "./routineOrigin";
describe("routine provenance only", () => {
  it("reads a compact source snapshot without creating containment", () => {
    expect(readRoutineOrigin({ routine_origin: { name: "Schule", symbol: "School", color: "mint", instance_id: "one" } })).toEqual({ name: "Schule", symbol: "School", color: "mint", instanceId: "one" });
  });
  it("ignores malformed or absent provenance", () => {
    expect(readRoutineOrigin(null)).toBeNull();
    expect(readRoutineOrigin({ routine_origin: { name: "Schule" } })).toBeNull();
  });
});