/**
 * Phase 1 — Sliding device-token TTL contract.
 *
 * findDeviceSession() pushes the session's expires_at forward by the full
 * TTL on every successful read. We can't easily stand up the Supabase
 * client in a unit test, so we Vitest the pure helper that owns the
 * timestamp math (`computeSlidingDeviceTokenExpiry`) and assert that:
 *   1. The TTL constant resolves to 30 days (720 hours).
 *   2. Two consecutive reads at different clocks always push the expiry
 *      forward — i.e. the slide never moves expiry backwards.
 *   3. The returned ISO string round-trips to the same millisecond.
 */
import { describe, expect, it } from "vitest";

import {
  DEFAULT_DEVICE_TOKEN_TTL_HOURS,
  SLIDE_DEVICE_TOKEN_TTL_MS,
  computeSlidingDeviceTokenExpiry,
} from "./plannerSync.server";

describe("device-token sliding TTL", () => {
  it("uses a 30-day (720h) TTL window", () => {
    expect(DEFAULT_DEVICE_TOKEN_TTL_HOURS).toBe(720);
    expect(SLIDE_DEVICE_TOKEN_TTL_MS).toBe(720 * 60 * 60 * 1000);
  });

  it("returns now + TTL as the next expiry", () => {
    const now = Date.UTC(2026, 4, 19, 12, 0, 0);
    const { expiresAtMs, expiresAt } = computeSlidingDeviceTokenExpiry(now);
    expect(expiresAtMs).toBe(now + SLIDE_DEVICE_TOKEN_TTL_MS);
    expect(new Date(expiresAt).getTime()).toBe(expiresAtMs);
  });

  it("slides expiry forward on every successive read", () => {
    const t0 = Date.UTC(2026, 4, 19, 12, 0, 0);
    const t1 = t0 + 60 * 1000; // 1 minute later
    const t2 = t1 + 60 * 60 * 1000; // 1 hour after that
    const e0 = computeSlidingDeviceTokenExpiry(t0).expiresAtMs;
    const e1 = computeSlidingDeviceTokenExpiry(t1).expiresAtMs;
    const e2 = computeSlidingDeviceTokenExpiry(t2).expiresAtMs;
    expect(e1).toBeGreaterThan(e0);
    expect(e2).toBeGreaterThan(e1);
    expect(e2 - e0).toBe(t2 - t0);
  });
});
