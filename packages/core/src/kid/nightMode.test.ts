import { describe, expect, it } from "vitest";
import {
  isBedtimeActivity,
  isNightActive,
  parentNightBanner,
  resolveKidDayView,
  shouldAskAfterComplete,
} from "./nightMode";

const night = { startedAt: "2026-11-04T19:30:00.000Z", releasedAt: null };

describe("bedtime", () => {
  it("recognises Schlafen im Bett by label", () => {
    expect(isBedtimeActivity({ label: "Schlafen im Bett" })).toBe(true);
    expect(isBedtimeActivity({ label: "Zähneputzen" })).toBe(false);
  });
  it("explicit flag wins over label", () => {
    expect(isBedtimeActivity({ isBedtime: false, label: "Schlafen im Bett" })).toBe(false);
  });
  it("Kid View never asks after bedtime, parent view still does", () => {
    expect(shouldAskAfterComplete({ view: "kid", isBedtime: true })).toBe(false);
    expect(shouldAskAfterComplete({ view: "parent", isBedtime: true })).toBe(true);
    expect(shouldAskAfterComplete({ view: "kid", isBedtime: false })).toBe(true);
  });
});

describe("night state", () => {
  it("stays night across the 3 a.m. rollover until released", () => {
    expect(
      resolveKidDayView({ state: night, nowHHMM: "03:05", todayKey: "2026-11-05", startedDayKey: "2026-11-04" }),
    ).toBe("night");
  });
  it("parent release ends the night", () => {
    const released = { ...night, releasedAt: "2026-11-05T06:10:00.000Z" };
    expect(isNightActive(released)).toBe(false);
  });
  it("an old release does not end a newer night", () => {
    expect(isNightActive({ startedAt: night.startedAt, releasedAt: "2026-11-03T06:00:00.000Z" })).toBe(true);
  });
  it("optional latest wake ends the night on the next day only", () => {
    const base = { state: night, todayKey: "2026-11-05", startedDayKey: "2026-11-04", latestWake: "07:30" };
    expect(resolveKidDayView({ ...base, nowHHMM: "07:00" })).toBe("night");
    expect(resolveKidDayView({ ...base, nowHHMM: "07:30" })).toBe("day");
    expect(resolveKidDayView({ ...base, todayKey: "2026-11-04", nowHHMM: "21:00" })).toBe("night");
  });
  it("parent banner: evening before rollover, morning after", () => {
    expect(parentNightBanner({ state: night, todayKey: "2026-11-04", startedDayKey: "2026-11-04" })).toBe("evening");
    expect(parentNightBanner({ state: night, todayKey: "2026-11-05", startedDayKey: "2026-11-04" })).toBe("morning");
    expect(parentNightBanner({ state: null, todayKey: "2026-11-05", startedDayKey: null })).toBe("none");
  });
});

import { nightTalkSlotKeys, NIGHT_TALK_WISHES } from "./nightMode";
describe("nightTalkSlotKeys", () => {
  it("keeps defaults, adds marked sentences, drops switched-off defaults", () => {
    const keys = nightTalkSlotKeys({
      "body.thirsty": { nightAvailable: false },
      "talk.custom.oma-abc": { nightAvailable: true },
      "talk.custom.other": { nightAvailable: null },
    });
    expect(keys).not.toContain("body.thirsty");
    expect(keys).toContain("body.toilet");
    expect(keys).toContain("talk.custom.oma-abc");
    expect(keys).not.toContain("talk.custom.other");
  });
  it("offers Wickeln at night", () => {
    expect(NIGHT_TALK_WISHES).toContain("diaper");
  });
});

import { isNightPaused as _paused, nightPauseQuickActions as _quick, resolveKidDayView as _view } from "./nightMode";
describe("night pause", () => {
  const night = { startedAt: "2026-11-15T19:00:00Z", releasedAt: null };
  it("paused night shows the day in Kid View but stays active", () => {
    const s = { ...night, pausedAt: "2026-11-16T01:30:00Z" };
    expect(_paused(s)).toBe(true);
    expect(_view({ state: s, nowHHMM: "02:30", todayKey: "2026-11-16", startedDayKey: "2026-11-15" })).toBe("day");
  });
  it("a pause from an older night does not pause tonight", () => {
    expect(_paused({ ...night, pausedAt: "2026-11-14T01:00:00Z" })).toBe(false);
  });
  it("learned night activities push out the defaults (Auto fahren, Buch lesen, Kuscheln)", () => {
    const concepts = [
      { conceptId: "a", label: "Auto fahren" },
      { conceptId: "b", label: "Buch lesen" },
      { conceptId: "k", label: "Kuscheln" },
      { conceptId: "s", label: "Snack" },
    ];
    expect(_quick({ concepts, learned: [] }).map((c) => c.conceptId)).toEqual(["a", "b", "k"]);
    expect(_quick({ concepts, learned: ["s"] }).map((c) => c.conceptId)).toEqual(["s", "a", "b"]);
  });
});

import { parentNightBanner as _banner, nightStartNeedsConfirm } from "./nightMode";
describe("morning-started night", () => {
  const night = { startedAt: "2026-11-16T05:30:03Z", releasedAt: "2026-11-16T05:18:10Z" };
  it("puts the banner at the top when the night started before noon", () => {
    expect(_banner({ state: night, todayKey: "2026-11-16", startedDayKey: "2026-11-16", startedHHMM: "06:30" })).toBe("morning");
  });
  it("keeps the evening banner for a 20:00 start", () => {
    expect(_banner({ state: night, todayKey: "2026-11-16", startedDayKey: "2026-11-16", startedHHMM: "20:00" })).toBe("evening");
  });
  it("asks before starting a night between 03:00 and 12:00 only", () => {
    expect(nightStartNeedsConfirm("06:30")).toBe(true);
    expect(nightStartNeedsConfirm("19:30")).toBe(false);
    expect(nightStartNeedsConfirm("01:00")).toBe(false);
  });
});
