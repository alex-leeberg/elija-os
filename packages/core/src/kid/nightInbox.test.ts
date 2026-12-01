import { describe, expect, it } from "vitest";
import { nightInboxStartMs, splitNightMessages } from "./nightMode";

const night = { startedAt: "2026-11-05T20:00:00.000Z", releasedAt: null };
const dayStart = Date.parse("2026-11-06T02:00:00.000Z");

describe("night inbox", () => {
  it("reaches back to the night start after the 03:00 rollover", () => {
    expect(nightInboxStartMs(night, dayStart)).toBe(Date.parse(night.startedAt));
  });
  it("keeps the day start once the night is released", () => {
    expect(nightInboxStartMs({ ...night, releasedAt: "2026-11-06T06:00:00.000Z" }, dayStart)).toBe(dayStart);
  });
  it("puts sentences after bedtime under the banner", () => {
    const msgs = [{ createdAt: "2026-11-05T19:00:00.000Z" }, { createdAt: "2026-11-05T23:00:00.000Z" }];
    const r = splitNightMessages(msgs, night);
    expect(r.night).toHaveLength(1);
    expect(r.day).toHaveLength(1);
  });
});
