import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  busHasNewerStamp,
  latestKnownRevision,
  publishDayStamp,
  resetDayRevisionBus,
  subscribeDayStamp,
} from "./dayRevisionBus";

const stamp = (dayId: string | null, revision: number) => ({ dayId, revision });

describe("dayRevisionBus", () => {
  beforeEach(() => resetDayRevisionBus());

  it("wakes other readers only on a newer revision", () => {
    const seen = vi.fn();
    subscribeDayStamp("f1", seen);
    publishDayStamp("f1", stamp("d1", 5));
    publishDayStamp("f1", stamp("d1", 5));
    publishDayStamp("f1", stamp("d1", 4));
    publishDayStamp("f1", stamp("d1", 6));
    expect(seen.mock.calls.map((c) => c[0].revision)).toEqual([5, 6]);
    expect(latestKnownRevision("f1")).toBe(6);
  });

  it("wakes readers when the day row itself was replaced", () => {
    const seen = vi.fn();
    subscribeDayStamp("f1", seen);
    publishDayStamp("f1", stamp("old", 15));
    publishDayStamp("f1", stamp("new", 1));
    expect(seen.mock.calls.map((c) => c[0].dayId)).toEqual(["old", "new"]);
    expect(busHasNewerStamp("f1", stamp("old", 15))).toBe(true);
  });

  it("keeps families apart", () => {
    const a = vi.fn();
    subscribeDayStamp("f1", a);
    publishDayStamp("f2", stamp("d2", 9));
    expect(a).not.toHaveBeenCalled();
    expect(latestKnownRevision("f1")).toBe(0);
  });

  it("ignores missing ids and non-revisions", () => {
    const seen = vi.fn();
    subscribeDayStamp("f1", seen);
    publishDayStamp(null, stamp("d1", 3));
    publishDayStamp("f1", stamp("d1", 0));
    publishDayStamp("f1", stamp("d1", Number.NaN));
    expect(seen).not.toHaveBeenCalled();
  });

  it("unsubscribes cleanly", () => {
    const seen = vi.fn();
    const off = subscribeDayStamp("f1", seen);
    off();
    publishDayStamp("f1", stamp("d1", 2));
    expect(seen).not.toHaveBeenCalled();
  });
});
