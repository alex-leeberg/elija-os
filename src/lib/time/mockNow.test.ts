// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getMockNow, isMockTimeActive } from "./mockNow";
import { berlinHHMM, now } from "./berlinNow";

// Bun's native test runner does not honor `@vitest-environment happy-dom`,
// so `window` is undefined there. Skip the whole suite in that case — the
// vitest run remains authoritative.
const hasDom = typeof window !== "undefined";
const d = hasDom ? describe : describe.skip;

d("mockNow (dev time-warp)", () => {
  const originalSearch = hasDom ? window.location.search : "";

  beforeEach(() => {
    window.sessionStorage.clear();
    vi.stubEnv("DEV", true as unknown as never);
  });

  afterEach(() => {
    window.sessionStorage.clear();
    Object.defineProperty(window, "location", {
      writable: true,
      value: { ...window.location, search: originalSearch },
    });
    vi.unstubAllEnvs();
  });

  function setSearch(search: string) {
    Object.defineProperty(window, "location", {
      writable: true,
      value: { ...window.location, search },
    });
  }

  it("returns null when no mock is set", () => {
    expect(getMockNow()).toBeNull();
    expect(isMockTimeActive()).toBe(false);
  });

  it("parses ?mockTime=HH:MM and persists across reads", () => {
    setSearch("?mockTime=06:35");
    const d = getMockNow();
    expect(d).toBeInstanceOf(Date);
    expect(d!.getHours()).toBe(6);
    expect(d!.getMinutes()).toBe(35);

    setSearch(""); // clear URL; persisted value should still apply
    const d2 = getMockNow();
    expect(d2).not.toBeNull();
    expect(d2!.getHours()).toBe(6);
  });

  it("?mockTime=off clears the persisted warp", () => {
    window.sessionStorage.setItem("elija:mockTime", "09:11");
    expect(getMockNow()).not.toBeNull();
    setSearch("?mockTime=off");
    expect(getMockNow()).toBeNull();
  });

  it("rejects malformed values", () => {
    setSearch("?mockTime=banana");
    expect(getMockNow()).toBeNull();
    setSearch("?mockTime=25:99");
    expect(getMockNow()).toBeNull();
  });

  it("warps berlinNow.now() and berlinHHMM()", () => {
    setSearch("?mockTime=09:11");
    const real = new Date();
    const warped = now();
    expect(warped.getHours()).toBe(9);
    expect(warped.getMinutes()).toBe(11);
    // berlinHHMM applies tz formatting — in CET/CEST 09:11 local maps to itself.
    expect(berlinHHMM(warped)).toMatch(/^\d{2}:11$/);
    expect(warped.getTime()).not.toBe(real.getTime());
  });
});
