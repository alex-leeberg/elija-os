import { describe, expect, it } from "vitest";

import {
  DEFAULT_PUBLIC_LOCALE,
  localeFromAcceptLanguage,
  parsePublicLocale,
  resolvePublicLocale,
} from "./requestLocale";

describe("parsePublicLocale", () => {
  it("accepts supported locales and region variants", () => {
    expect(parsePublicLocale("de")).toBe("de");
    expect(parsePublicLocale("DE-AT")).toBe("de");
    expect(parsePublicLocale("en-GB")).toBe("en");
  });

  it("rejects unsupported and empty values", () => {
    expect(parsePublicLocale("fr")).toBeNull();
    expect(parsePublicLocale("")).toBeNull();
    expect(parsePublicLocale(null)).toBeNull();
  });
});

describe("localeFromAcceptLanguage", () => {
  it("defaults to German when the header is missing or unsupported", () => {
    expect(localeFromAcceptLanguage(null)).toBe("de");
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9")).toBe(DEFAULT_PUBLIC_LOCALE);
  });

  it("picks the highest-quality supported locale", () => {
    expect(localeFromAcceptLanguage("en-US,en;q=0.9,de;q=0.4")).toBe("en");
    expect(localeFromAcceptLanguage("en;q=0.3,de-DE;q=0.8")).toBe("de");
  });

  it("skips unsupported languages ranked higher", () => {
    expect(localeFromAcceptLanguage("fr;q=1.0,en;q=0.5")).toBe("en");
  });

  it("ignores q=0 entries", () => {
    expect(localeFromAcceptLanguage("en;q=0,de;q=0.2")).toBe("de");
  });
});

describe("resolvePublicLocale", () => {
  it("lets an explicit value win", () => {
    expect(resolvePublicLocale({ acceptLanguage: "de-DE", explicit: "en" })).toBe("en");
  });

  it("always serves German without an explicit choice, whatever the browser asks", () => {
    expect(resolvePublicLocale({ acceptLanguage: "en-US,en;q=0.9", explicit: "xx" })).toBe("de");
    expect(resolvePublicLocale({ acceptLanguage: "en-US" })).toBe("de");
    expect(resolvePublicLocale({})).toBe("de");
  });
});
