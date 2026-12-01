import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  BEAR_PILL_PRIORITY,
  activeBearPillId,
  claimBearPill,
  releaseBearPill,
  resetBearPills,
  subscribeBearPills,
} from "./bearPillStore";

describe("bearPillStore", () => {
  beforeEach(() => resetBearPills());

  it("shows nothing while nobody claims the slot", () => {
    expect(activeBearPillId()).toBeNull();
  });

  it("lets a confirmation displace a suggestion and hands the slot back", () => {
    claimBearPill("relieve", BEAR_PILL_PRIORITY.suggestion);
    expect(activeBearPillId()).toBe("relieve");

    claimBearPill("confirm-charge", BEAR_PILL_PRIORITY.confirmation);
    expect(activeBearPillId()).toBe("confirm-charge");

    releaseBearPill("confirm-charge");
    expect(activeBearPillId()).toBe("relieve");
  });

  it("keeps the newest claim on equal priority", () => {
    claimBearPill("a", BEAR_PILL_PRIORITY.suggestion);
    claimBearPill("b", BEAR_PILL_PRIORITY.suggestion);
    expect(activeBearPillId()).toBe("b");
  });

  it("never lets two pills be active at once", () => {
    claimBearPill("a", BEAR_PILL_PRIORITY.confirmation);
    claimBearPill("b", BEAR_PILL_PRIORITY.confirmation);
    claimBearPill("c", BEAR_PILL_PRIORITY.suggestion);
    const active = activeBearPillId();
    expect(active).toBe("b");
    expect(["a", "c"]).not.toContain(active);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const spy = vi.fn();
    const off = subscribeBearPills(spy);
    claimBearPill("a", 1);
    expect(spy).toHaveBeenCalledTimes(1);
    releaseBearPill("a");
    expect(spy).toHaveBeenCalledTimes(2);
    off();
    claimBearPill("b", 1);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("ignores a repeated claim with the same priority", () => {
    const spy = vi.fn();
    const off = subscribeBearPills(spy);
    claimBearPill("a", 1);
    claimBearPill("a", 1);
    expect(spy).toHaveBeenCalledTimes(1);
    off();
  });

  it("ignores releasing an unknown id", () => {
    const spy = vi.fn();
    const off = subscribeBearPills(spy);
    releaseBearPill("nope");
    expect(spy).not.toHaveBeenCalled();
    off();
  });
});
