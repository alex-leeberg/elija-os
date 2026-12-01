import { describe, expect, it } from "vitest";

import {
  DEFAULT_CHILD_NAME,
  childFirstName,
  childNamePossessive,
  resolveChildName,
} from "./childName";

describe("child name resolution", () => {
  it("falls back to the founder name only when nothing is stored", () => {
    expect(resolveChildName(null)).toBe(DEFAULT_CHILD_NAME);
    expect(resolveChildName("   ")).toBe(DEFAULT_CHILD_NAME);
    expect(resolveChildName("Lukas")).toBe("Lukas");
  });

  it("uses the first name only", () => {
    expect(childFirstName("Elija Besuch")).toBe("Elija");
    expect(childFirstName(undefined)).toBe("Elija");
  });
});

describe("childNamePossessive", () => {
  it("builds the German genitive", () => {
    expect(childNamePossessive("Elija", "de")).toBe("Elijas");
    expect(childNamePossessive("Mia", "de-DE")).toBe("Mias");
  });

  it("builds the English possessive", () => {
    expect(childNamePossessive("Elija", "en")).toBe("Elija's");
    expect(childNamePossessive("Mia", "en-GB")).toBe("Mia's");
  });

  it("uses a bare apostrophe for sibilant endings in both languages", () => {
    expect(childNamePossessive("Lukas", "de")).toBe("Lukas'");
    expect(childNamePossessive("Lukas", "en")).toBe("Lukas'");
    expect(childNamePossessive("Max", "de")).toBe("Max'");
  });
});
