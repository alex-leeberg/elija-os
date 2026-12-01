import { describe, expect, it } from "vitest";

import { resolveStoredLocale } from "./resolveStoredLocale";

describe("resolveStoredLocale", () => {
  it("falls back to German when nothing is stored", () => {
    expect(resolveStoredLocale(null)).toBe("de");
    expect(resolveStoredLocale(undefined)).toBe("de");
    expect(resolveStoredLocale("")).toBe("de");
  });

  it("keeps the live language when the profile has no stored value", () => {
    expect(resolveStoredLocale(null, "en")).toBe("en");
    expect(resolveStoredLocale(null, "en-GB")).toBe("en");
  });

  it("honours an explicitly stored locale", () => {
    expect(resolveStoredLocale("en", "de")).toBe("en");
    expect(resolveStoredLocale("de-DE", "en")).toBe("de");
  });

  it("ignores unsupported values", () => {
    expect(resolveStoredLocale("fr", "en")).toBe("en");
    expect(resolveStoredLocale("fr", "fr")).toBe("de");
  });
});
