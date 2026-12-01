import { describe, it, expect } from "vitest";

import {
  assertFamilyPrefix,
  isExpiredExportObject,
  FAMILY_PREFIXED_BUCKETS,
  EXPORT_RETENTION_DAYS,
} from "./gdprRetention";

const FAMILY = "c8bfe37f-8899-4ffd-8999-2cb4d2954110";
const NOW = new Date("2026-07-26T12:00:00Z");

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

describe("assertFamilyPrefix", () => {
  it("accepts a well-formed uuid", () => {
    expect(assertFamilyPrefix(FAMILY)).toBe(FAMILY);
  });

  it.each(["", "/", "..", "rls-verification", "*", `${FAMILY}/..`, " "])(
    "refuses %j",
    (bad) => {
      expect(() => assertFamilyPrefix(bad)).toThrow(/refusing non-uuid family prefix/);
    },
  );
});

describe("isExpiredExportObject", () => {
  it("keeps a fresh bundle", () => {
    expect(isExpiredExportObject({ name: "a.zip", created_at: daysAgo(1) }, NOW)).toBe(false);
  });

  it("keeps a bundle exactly at the retention boundary", () => {
    expect(
      isExpiredExportObject({ name: "a.zip", created_at: daysAgo(EXPORT_RETENTION_DAYS) }, NOW),
    ).toBe(false);
  });

  it("expires a bundle past the retention window", () => {
    expect(isExpiredExportObject({ name: "a.zip", created_at: daysAgo(8) }, NOW)).toBe(true);
  });

  it("falls back to updated_at when created_at is absent", () => {
    expect(
      isExpiredExportObject({ name: "a.zip", created_at: null, updated_at: daysAgo(30) }, NOW),
    ).toBe(true);
  });

  it("keeps objects it cannot date (fail-safe)", () => {
    expect(isExpiredExportObject({ name: "a.zip" }, NOW)).toBe(false);
    expect(isExpiredExportObject({ name: "a.zip", created_at: "not-a-date" }, NOW)).toBe(false);
  });

  it("honours a custom ttl", () => {
    expect(isExpiredExportObject({ name: "a.zip", created_at: daysAgo(2) }, NOW, 1)).toBe(true);
  });
});

describe("FAMILY_PREFIXED_BUCKETS", () => {
  it("covers every bucket that stores family data", () => {
    expect([...FAMILY_PREFIXED_BUCKETS]).toEqual(
      expect.arrayContaining(["medical-documents", "symbol-assets", "gdpr-exports", "avatars"]),
    );
  });
});
