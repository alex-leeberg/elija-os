import { describe, expect, it } from "vitest";

import { inferSexFromPronouns } from "./growthObservations.server";

describe("inferSexFromPronouns", () => {
  it("defaults to boys when null/empty/unknown", () => {
    expect(inferSexFromPronouns(null)).toBe("boys");
    expect(inferSexFromPronouns("")).toBe("boys");
    expect(inferSexFromPronouns("they/them")).toBe("boys");
    expect(inferSexFromPronouns("he/him")).toBe("boys");
  });

  it("maps feminine pronouns (EN/DE) to girls", () => {
    expect(inferSexFromPronouns("she/her")).toBe("girls");
    expect(inferSexFromPronouns("She/Her")).toBe("girls");
    expect(inferSexFromPronouns("sie/ihr")).toBe("girls");
    expect(inferSexFromPronouns("Sie / ihre")).toBe("girls");
    expect(inferSexFromPronouns("hers")).toBe("girls");
  });
});
