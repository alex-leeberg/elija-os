import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  closeLoginOverlay,
  getSnapshot,
  openLoginOverlay,
  resetLoginOverlay,
  subscribe,
} from "./loginOverlayStore";

describe("loginOverlayStore", () => {
  beforeEach(() => {
    resetLoginOverlay();
  });

  it("starts closed", () => {
    expect(getSnapshot().open).toBe(false);
  });

  it("opens and closes, notifying subscribers", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    openLoginOverlay();
    expect(getSnapshot().open).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    closeLoginOverlay();
    expect(getSnapshot().open).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it("is idempotent — repeat calls emit nothing", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    openLoginOverlay();
    openLoginOverlay();
    expect(listener).toHaveBeenCalledTimes(1);

    closeLoginOverlay();
    closeLoginOverlay();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it("keeps a stable snapshot reference between changes (useSyncExternalStore safety)", () => {
    const first = getSnapshot();
    expect(getSnapshot()).toBe(first);
    openLoginOverlay();
    expect(getSnapshot()).not.toBe(first);
  });
});

describe("loginOverlayStore return path", () => {
  beforeEach(() => {
    resetLoginOverlay();
  });

  it("defaults to the current screen so Google returns where the visitor was", () => {
    // Node env: the store only reads `location`, so a minimal stub is enough.
    (globalThis as { window?: unknown }).window = {
      location: { pathname: "/admin/plan", search: "?tab=today" },
    };
    try {
      openLoginOverlay();
      expect(getSnapshot().returnPath).toBe("/admin/plan?tab=today");
    } finally {
      delete (globalThis as { window?: unknown }).window;
    }
  });

  it("sanitises an explicit path and refuses off-origin targets", () => {
    openLoginOverlay("//evil.example");
    expect(getSnapshot().returnPath).toBe("/login");
    closeLoginOverlay();
    openLoginOverlay("/admin/live");
    expect(getSnapshot().returnPath).toBe("/admin/live");
  });

  it("resets the return path on close", () => {
    openLoginOverlay("/admin/live");
    closeLoginOverlay();
    expect(getSnapshot().returnPath).toBe("/login");
  });
});
