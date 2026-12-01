import { describe, expect, it } from "vitest";

import { berlinDateISO, elijaDayKey } from "./berlinNow";

/** Berlin is UTC+2 in September (CEST). */
const utc = (iso: string) => new Date(iso);

describe("elijaDayKey", () => {
  it("keeps the previous date until 03:00 Berlin", () => {
    // 23:59 Berlin on the 5th
    expect(elijaDayKey(utc("2026-09-05T21:59:00Z"))).toBe("2026-09-05");
    // 00:30 Berlin on the 6th — still "the 5th" for the planner
    expect(elijaDayKey(utc("2026-09-05T22:30:00Z"))).toBe("2026-09-05");
    // 02:59 Berlin on the 6th
    expect(elijaDayKey(utc("2026-09-06T00:59:00Z"))).toBe("2026-09-05");
  });

  it("flips exactly at 03:00 Berlin", () => {
    expect(elijaDayKey(utc("2026-09-06T01:00:00Z"))).toBe("2026-09-06");
    expect(elijaDayKey(utc("2026-09-06T10:00:00Z"))).toBe("2026-09-06");
  });

  it("is independent of the client's own timezone (pure instant maths)", () => {
    // Same instant, no local Date component used anywhere.
    const instant = utc("2026-09-05T22:30:00Z");
    expect(elijaDayKey(instant)).toBe("2026-09-05");
    // Berlin calendar date already advanced — that is exactly the mismatch
    // that made the curated day invisible.
    expect(berlinDateISO(instant)).toBe("2026-09-06");
  });

  it("survives the winter offset (CET, UTC+1)", () => {
    expect(elijaDayKey(utc("2026-01-15T01:30:00Z"))).toBe("2026-01-14"); // 02:30 Berlin
    expect(elijaDayKey(utc("2026-01-15T02:30:00Z"))).toBe("2026-01-15"); // 03:30 Berlin
  });
});
