import { describe, expect, it } from "vitest";
import { nextRunAt, relativeSince } from "./brainBoardPresentation";

describe("nextRunAt (Berlin time)", () => {
  it("daily 05:15 after 09:56 Berlin is tomorrow 05:15 Berlin (03:15 UTC in summer)", () => {
    const now = new Date("2026-10-12T07:56:00Z");
    expect(nextRunAt("15 5 * * *", now)?.toISOString()).toBe("2026-10-13T03:15:00.000Z");
  });
  it("every 15 minutes picks the next quarter", () => {
    expect(nextRunAt("*/15 * * * *", new Date("2026-10-12T07:56:00Z"))?.toISOString()).toBe("2026-10-12T08:00:00.000Z");
  });
  it("no cron means no next run", () => {
    expect(nextRunAt(null)).toBeNull();
  });
});

describe("relativeSince", () => {
  it("31 minutes ago in German", () => {
    expect(relativeSince("2026-10-12T07:25:00Z", "de", new Date("2026-10-12T07:56:00Z"))).toBe("31 Min.");
  });
});
