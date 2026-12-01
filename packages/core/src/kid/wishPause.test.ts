import { describe, expect, it } from "vitest";
import { pauseForWish, pauseUntil, untilSummer, isPauseActive, visiblePromises, suggestPauseReason, pauseTalkerLine, pauseBearLine, changeLineFor, type WishPromise } from "./wishPromise";
import { messagePillTone, planMessagePill } from "./messagePill";

const base: WishPromise = { id: "p1", conceptId: "strand", label: "Strand", kind: "pause", startedAt: "2026-11-12T10:00:00Z", targetAt: null, targetDate: "2027-05-31", pausedAt: null, status: "active", messageId: "m1", pauseReason: "season" };

describe("Macht Pause", () => {
  it("summer pause ends the day before 1 June", () => {
    expect(untilSummer("2026-11-12")).toBe("2027-05-31");
    expect(untilSummer("2027-03-01")).toBe("2027-05-31");
    expect(untilSummer("2027-07-01")).toBe("2028-05-31");
  });
  it("durations", () => {
    expect(pauseUntil("today", "2026-11-12")).toBe("2026-11-12");
    expect(pauseUntil("week", "2026-11-12")).toBe("2026-11-18");
    expect(pauseUntil("open", "2026-11-12")).toBeNull();
  });
  it("is found by activity and expires after its last day", () => {
    expect(pauseForWish([base], { conceptId: "strand", label: "x" }, "2026-11-12")?.id).toBe("p1");
    expect(isPauseActive(base, "2027-06-01")).toBe(false);
    expect(isPauseActive({ ...base, targetDate: null }, "2030-01-01")).toBe(true);
  });
  it("never appears in the hourglass/calendar strip", () => {
    expect(visiblePromises([base], Date.parse("2026-11-12T12:00:00Z"), "2026-11-12")).toEqual([]);
  });
  it("season keeps joy, closed rests", () => {
    expect(pauseTalkerLine(base).key).toBe("live:promise.pauseJoy.joy");
    expect(pauseTalkerLine({ ...base, pauseReason: "closed" }).key).toBe("live:promise.pauseJoy.rest");
    expect(suggestPauseReason("Strand")).toBe("season");
  });
  it("pill turns grey and offers pause in the menu", () => {
    expect(messagePillTone({ energyPoints: null, logged: false, promise: "pause" })).toBe("paused");
    expect(planMessagePill(["picture", "later", "pause", "play"]).menu).toContain("pause");
  });
  it("seasons: winter/spring/autumn end the day before their start", () => {
    expect(pauseUntil("winter", "2026-11-14")).toBe("2026-11-30");
    expect(pauseUntil("spring", "2026-11-14")).toBe("2027-02-28");
    expect(pauseUntil("autumn", "2026-11-14")).toBe("2027-08-31");
  });
  it("bear names the chosen season", () => {
    expect(pauseBearLine({ ...base, targetDate: "2026-11-30" }).key).toBe("live:promise.pauseBear.season_winter");
    expect(pauseBearLine({ ...base, targetDate: "2027-05-31" }).key).toBe("live:promise.pauseBear.season_summer");
    expect(pauseBearLine({ ...base, pauseReason: "general" }).key).toBe("live:promise.pauseBear.general");
  });
  it("a pause is never announced as a Planänderung", () => {
    expect(changeLineFor({ ...base, changeKind: "moved", changedAt: "2026-11-14T10:00:00Z" }, Date.parse("2026-11-14T10:00:10Z"), "2026-11-14")).toBeNull();
  });
  it("unknown activities default to the neutral pause", () => {
    expect(suggestPauseReason("Geburtstagsparty")).toBe("general");
  });
});
