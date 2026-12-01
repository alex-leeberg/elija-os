import { describe, expect, it } from "vitest";

import { fillChildName } from "@/server/brainBoard.functions";

describe("fillChildName", () => {
  it("replaces every child-name placeholder without changing unrelated copy", () => {
    expect(fillChildName("{{child_name}} plant mit {{ CHILD_NAME }}.", "Ari")).toBe("Ari plant mit Ari.");
    expect(fillChildName("Kein Platzhalter", "Ari")).toBe("Kein Platzhalter");
    expect(fillChildName(null, "Ari")).toBeNull();
  });
});