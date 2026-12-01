import { describe, expect, it } from "vitest";

import { numericEntryPrefKey, parseNumericEntryMode } from "./numericEntryPref";

describe("numericEntryPrefKey", () => {
  it("namespaces the key per variant", () => {
    expect(numericEntryPrefKey("duration")).toBe("elija.numberEntry.duration");
    expect(numericEntryPrefKey("time")).toBe("elija.numberEntry.time");
    expect(numericEntryPrefKey("integer")).toBe("elija.numberEntry.integer");
  });
});

describe("parseNumericEntryMode", () => {
  it("only 'typed' opts out of the wheel", () => {
    expect(parseNumericEntryMode("typed")).toBe("typed");
  });

  it("defaults to the wheel for anything else", () => {
    expect(parseNumericEntryMode("wheel")).toBe("wheel");
    expect(parseNumericEntryMode(null)).toBe("wheel");
    expect(parseNumericEntryMode(undefined)).toBe("wheel");
    expect(parseNumericEntryMode("garbage")).toBe("wheel");
  });
});
