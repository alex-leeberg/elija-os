import { describe, expect, it } from "vitest";

import { hasUnsavedItemId, isPersistedItemId } from "./reorderIds";

describe("reorderIds", () => {
  it("accepts real uuids", () => {
    expect(isPersistedItemId("3f9a1c2e-4b5d-4e6f-8a90-1b2c3d4e5f60")).toBe(true);
    expect(hasUnsavedItemId(["3f9a1c2e-4b5d-4e6f-8a90-1b2c3d4e5f60"])).toBe(false);
  });

  it("rejects optimistic and projected ids", () => {
    expect(isPersistedItemId("optimistic-brush-teeth-1712345")).toBe(false);
    expect(isPersistedItemId("demo:morning:1")).toBe(false);
    expect(isPersistedItemId(null)).toBe(false);
    expect(hasUnsavedItemId(["3f9a1c2e-4b5d-4e6f-8a90-1b2c3d4e5f60", "optimistic-x"])).toBe(true);
  });
});
