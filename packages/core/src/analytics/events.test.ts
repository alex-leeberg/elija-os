import { describe, expect, it } from "vitest";

import {
  classifyDevice,
  isAnalyticsEvent,
  normalizeGeo,
  normalizeLocale,
  normalizePath,
  normalizeSurface,
  referrerHost,
  sanitizeProps,
} from "./events";

describe("analytics event whitelist", () => {
  it("accepts known names only", () => {
    expect(isAnalyticsEvent("pageview")).toBe(true);
    expect(isAnalyticsEvent("kid_micro_steps_opened")).toBe(true);
    expect(isAnalyticsEvent("kid_talk_phrase_spoken")).toBe(true);
    expect(isAnalyticsEvent("kid_flow_opened")).toBe(true);
    expect(isAnalyticsEvent("child_said_something")).toBe(false);
    expect(isAnalyticsEvent(42)).toBe(false);
  });

  it("falls back to the public surface", () => {
    expect(normalizeSurface("demo")).toBe("demo");
    expect(normalizeSurface("nonsense")).toBe("public");
  });
});

describe("classifyDevice", () => {
  it("buckets iPad as tablet and iPhone as mobile", () => {
    expect(classifyDevice("Mozilla/5.0 (iPad; CPU OS 17_0)")).toBe("tablet");
    expect(classifyDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile")).toBe("mobile");
    expect(classifyDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)")).toBe("desktop");
    expect(classifyDevice(null)).toBe("desktop");
  });

  it("treats Android without Mobile as tablet", () => {
    expect(classifyDevice("Mozilla/5.0 (Linux; Android 14; Pixel Tablet)")).toBe("tablet");
    expect(classifyDevice("Mozilla/5.0 (Linux; Android 14; Pixel) Mobile Safari")).toBe("mobile");
  });
});

describe("referrerHost", () => {
  it("keeps the host, drops www and our own domain", () => {
    expect(referrerHost("https://www.google.com/search?q=x")).toBe("google.com");
    expect(referrerHost("https://elija.life/science", "elija.life")).toBeNull();
    expect(referrerHost("https://www.elija.life/", "elija.life")).toBeNull();
    expect(referrerHost("not a url")).toBeNull();
    expect(referrerHost(null)).toBeNull();
  });
});

describe("normalizePath", () => {
  it("strips query and fragment", () => {
    expect(normalizePath("/science?utm_source=x#top")).toBe("/science");
  });

  it("collapses ids so top-pages stays readable", () => {
    expect(normalizePath("/p/123456789")).toBe("/p/:id");
    expect(normalizePath("/admin/1f0c9b6e-3d3a-4f2a-9a1b-2c3d4e5f6a7b/x")).toBe("/admin/:id/x");
  });

  it("rejects non-paths and keeps root", () => {
    expect(normalizePath("https://evil.example")).toBeNull();
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("/science/")).toBe("/science");
  });
});

describe("sanitizeProps", () => {
  it("keeps numbers, booleans and slug tokens", () => {
    expect(sanitizeProps({ steps: 4, done: true, concept: "tooth_brushing" })).toEqual({
      steps: 4,
      done: true,
      concept: "tooth_brushing",
    });
  });

  it("drops free text, bad keys and oversized payloads", () => {
    expect(sanitizeProps({ note: "Elija hat heute geweint" })).toEqual({});
    expect(sanitizeProps({ "bad key": 1 })).toEqual({});
    expect(sanitizeProps({ nan: Number.NaN })).toEqual({});
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, i]));
    expect(Object.keys(sanitizeProps(many))).toHaveLength(6);
  });

  it("ignores non-objects", () => {
    expect(sanitizeProps(null)).toEqual({});
    expect(sanitizeProps([1, 2])).toEqual({});
  });
});

describe("locale and geo normalisation", () => {
  it("accepts short locale tags only", () => {
    expect(normalizeLocale("de")).toBe("de");
    expect(normalizeLocale("en-US")).toBe("en-us");
    expect(normalizeLocale("de; DROP TABLE")).toBeNull();
  });

  it("drops edge placeholders", () => {
    expect(normalizeGeo("Hamburg")).toBe("Hamburg");
    expect(normalizeGeo("unknown")).toBeNull();
    expect(normalizeGeo("XX")).toBeNull();
    expect(normalizeGeo("")).toBeNull();
  });
});
