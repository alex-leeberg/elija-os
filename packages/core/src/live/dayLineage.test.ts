import { describe, expect, it } from "vitest";

import { isDayLineageReset, shouldApplyDayStamp } from "./dayLineage";

const stamp = (dayId: string | null, revision: number) => ({ dayId, revision });

describe("dayLineage", () => {
  it("applies anything when nothing was applied yet", () => {
    expect(shouldApplyDayStamp(null, stamp("a", 0))).toBe(true);
  });

  it("keeps the monotonic rule inside one day", () => {
    expect(shouldApplyDayStamp(stamp("a", 12), stamp("a", 13))).toBe(true);
    expect(shouldApplyDayStamp(stamp("a", 12), stamp("a", 12))).toBe(true);
    expect(shouldApplyDayStamp(stamp("a", 12), stamp("a", 11))).toBe(false);
  });

  it("accepts a rebuilt day even though its revision restarted at 1", () => {
    expect(isDayLineageReset(stamp("old", 15), stamp("new", 1))).toBe(true);
    expect(shouldApplyDayStamp(stamp("old", 15), stamp("new", 1))).toBe(true);
  });

  it("does not treat a missing day id as a new lineage", () => {
    expect(isDayLineageReset(stamp("a", 5), stamp(null, 0))).toBe(false);
    expect(shouldApplyDayStamp(stamp("a", 5), stamp(null, 0))).toBe(false);
  });

  it("never reports a reset without a previous stamp", () => {
    expect(isDayLineageReset(null, stamp("a", 1))).toBe(false);
  });
});
