import { describe, expect, it } from "vitest";

import {
  adoptSearchLocale,
  alignClientToServerLocale,
  localeAlternateLinks,
  localeSearchCorrection,
  normalizeLocale,
  pickEffectiveLocale,
  suggestLocaleHint,
} from "./localeHint";

describe("normalizeLocale", () => {
  it("accepts region variants and rejects the rest", () => {
    expect(normalizeLocale("de-AT")).toBe("de");
    expect(normalizeLocale("EN-GB")).toBe("en");
    expect(normalizeLocale("fr")).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
  });
});

describe("pickEffectiveLocale", () => {
  it("lets the explicit device choice win over the profile", () => {
    expect(pickEffectiveLocale({ explicit: "en", profile: "de", current: "de" })).toBe("en");
  });

  it("falls back profile → current → German", () => {
    expect(pickEffectiveLocale({ profile: "en", current: "de" })).toBe("en");
    expect(pickEffectiveLocale({ current: "en" })).toBe("en");
    expect(pickEffectiveLocale({})).toBe("de");
    expect(pickEffectiveLocale({ explicit: "fr", profile: "fr" })).toBe("de");
  });
});

describe("suggestLocaleHint", () => {
  it("suggests the device language when the app runs in another one", () => {
    expect(
      suggestLocaleHint({ navigatorLanguages: ["en-US", "de"], activeLocale: "de" }),
    ).toBe("en");
  });

  it("stays quiet when the device already matches", () => {
    expect(suggestLocaleHint({ navigatorLanguages: ["de-DE"], activeLocale: "de" })).toBeNull();
  });

  it("stays quiet after an explicit choice or a dismissal", () => {
    expect(
      suggestLocaleHint({ navigatorLanguages: ["en"], activeLocale: "de", explicitChoice: "de" }),
    ).toBeNull();
    expect(
      suggestLocaleHint({ navigatorLanguages: ["en"], activeLocale: "de", dismissed: true }),
    ).toBeNull();
  });

  it("ignores unsupported device languages", () => {
    expect(suggestLocaleHint({ navigatorLanguages: ["fr", "es"], activeLocale: "de" })).toBeNull();
    expect(suggestLocaleHint({ navigatorLanguages: [], activeLocale: "de" })).toBeNull();
  });

  it("only considers the highest-ranked supported language", () => {
    expect(suggestLocaleHint({ navigatorLanguages: ["de", "en"], activeLocale: "de" })).toBeNull();
  });
});

describe("localeSearchCorrection", () => {
  it("re-requests the page when the stored choice disagrees with the server", () => {
    expect(localeSearchCorrection({ serverLocale: "de", explicitChoice: "en" })).toBe("en");
  });

  it("stays put when the server already guessed right or nothing was chosen", () => {
    expect(localeSearchCorrection({ serverLocale: "en", explicitChoice: "en-GB" })).toBeNull();
    expect(localeSearchCorrection({ serverLocale: "de", explicitChoice: null })).toBeNull();
    expect(localeSearchCorrection({ serverLocale: "de", explicitChoice: "fr" })).toBeNull();
  });
});

describe("adoptSearchLocale", () => {
  it("adopts the language a shared link asks for", () => {
    expect(adoptSearchLocale({ searchLang: "en", activeLocale: "de" })).toBe("en");
    expect(adoptSearchLocale({ searchLang: "de-AT", activeLocale: "en" })).toBe("de");
  });

  it("stays quiet without a usable lang param or when already matching", () => {
    expect(adoptSearchLocale({ searchLang: "en", activeLocale: "en-GB" })).toBeNull();
    expect(adoptSearchLocale({ searchLang: null, activeLocale: "de" })).toBeNull();
    expect(adoptSearchLocale({ searchLang: "fr", activeLocale: "de" })).toBeNull();
  });
});


describe("localeAlternateLinks", () => {
  it("emits one alternate per locale plus an x-default on the bare German URL", () => {
    const links = localeAlternateLinks("https://elija.life/science/foo");
    expect(links).toEqual([
      { rel: "alternate", hrefLang: "en", href: "https://elija.life/science/foo?lang=en" },
      { rel: "alternate", hrefLang: "de", href: "https://elija.life/science/foo" },
      // Matches the German self-canonical exactly, so both signals agree.
      { rel: "alternate", hrefLang: "x-default", href: "https://elija.life/science/foo" },
    ]);
  });

  it("appends to an existing query string", () => {
    expect(localeAlternateLinks("https://elija.life/science?utm_source=x")[0].href).toBe(
      "https://elija.life/science?utm_source=x&lang=en",
    );
  });
});

describe("alignClientToServerLocale", () => {
  it("adopts the served language when nothing explicit exists", () => {
    expect(
      alignClientToServerLocale({ serverLocale: "de", activeLocale: "en" }),
    ).toBe("de");
  });

  it("stays quiet when the client already runs the served language", () => {
    expect(
      alignClientToServerLocale({ serverLocale: "de", activeLocale: "de" }),
    ).toBeNull();
  });

  it("never overrides an explicit device choice", () => {
    expect(
      alignClientToServerLocale({
        serverLocale: "de",
        activeLocale: "en",
        explicitChoice: "en",
      }),
    ).toBeNull();
  });

  it("never overrides an explicit ?lang= link", () => {
    expect(
      alignClientToServerLocale({
        serverLocale: "de",
        activeLocale: "en",
        searchLang: "en",
      }),
    ).toBeNull();
  });
});
