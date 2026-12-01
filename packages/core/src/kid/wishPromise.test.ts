import { describe, expect, it } from "vitest";
import { gentleNoLine, recentAlternatives, gentleNoForMessage,
  addDays, bearLineFor, extendTimer, pauseTimer, promiseState, resumeTimer, roughRemaining,
  sandFraction, sleepChain, sleepsUntil, startTimer, visiblePromises, weekdayOf, type WishPromise,
} from "./wishPromise";

const T0 = Date.parse("2026-11-09T10:00:00Z"); // Monday 11:00 Berlin
const base = (over: Partial<WishPromise>): WishPromise => ({
  id: "p", conceptId: "c", label: "Schwimmbad", kind: "timer", startedAt: new Date(T0).toISOString(),
  targetAt: null, targetDate: null, pausedAt: null, status: "active", messageId: null, ...over,
});

describe("sleeps", () => {
  it("counts nights to Sunday from Monday as 6", () => {
    expect(sleepsUntil("2026-11-15", "2026-11-09")).toBe(6);
    expect(weekdayOf("2026-11-15")).toBe(0);
  });
  it("chain runs from today to the promised day", () => {
    expect(sleepChain("2026-11-09", "2026-11-11")).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("hourglass", () => {
  const p = base(startTimer(T0, 120));
  it("is full at start, half after an hour, due after two", () => {
    expect(sandFraction(p, T0)).toBe(1);
    expect(sandFraction(p, T0 + 3_600_000)).toBeCloseTo(0.5);
    expect(promiseState(p, T0 + 7_200_000, "2026-11-09")).toBe("due");
  });
  it("pause freezes the sand and resume keeps the level", () => {
    const paused = { ...p, ...pauseTimer(T0 + 3_600_000) };
    expect(sandFraction(paused, T0 + 5_000_000)).toBeCloseTo(0.5);
    const resumed = { ...paused, ...resumeTimer(paused, T0 + 5_000_000) };
    expect(sandFraction(resumed, T0 + 5_000_000)).toBeCloseTo(0.5);
    expect(promiseState(resumed, T0 + 5_000_000, "2026-11-09")).toBe("running");
  });
  it("extending adds 15 minutes to the end", () => {
    expect(Date.parse(extendTimer(p, T0, 15).targetAt)).toBe(T0 + 135 * 60_000) // unchanged target math;
  });
  it("an hourglass from yesterday is never shown", () => {
    expect(visiblePromises([p], T0 + 86_400_000, "2026-11-10")).toEqual([]);
  });
});

describe("rough time", () => {
  it("rounds for calm speech", () => {
    expect(roughRemaining(60_000)).toEqual({ unit: "soon" });
    expect(roughRemaining(23 * 60_000)).toEqual({ unit: "minutes", value: 25 });
    expect(roughRemaining(125 * 60_000)).toEqual({ unit: "hours", value: 2 });
  });
});

describe("visibility & bear", () => {
  it("timers come before days; passed days and cancelled promises vanish", () => {
    const day = base({ id: "d", kind: "day", targetDate: "2026-11-15" });
    const old = base({ id: "o", kind: "day", targetDate: "2026-11-08" });
    const gone = base({ id: "g", kind: "day", targetDate: "2026-11-15", status: "cancelled" });
    const timer = base({ id: "t", ...startTimer(T0, 30) });
    expect(visiblePromises([day, old, gone, timer], T0, "2026-11-09").map((p) => p.id)).toEqual(["t", "d"]);
  });
  it("bear names the sleeps for a promised day", () => {
    const day = base({ kind: "day", targetDate: "2026-11-15" });
    expect(bearLineFor(day, T0, "2026-11-09")).toEqual({ key: "live:promise.bear.day", vars: { label: "Schwimmbad", count: 6, weekday: 0 } });
    expect(bearLineFor(day, T0, "2026-11-15").key).toBe("live:promise.bear.today");
  });
});

describe("asking again for a promised wish", () => {
  it("finds the promise by activity or label and shares joy instead", async () => {
    const { promiseForWish, anticipationLine } = await import("./wishPromise");
    const day = base({ id: "d", kind: "day", targetDate: "2026-11-15", conceptId: "swim" });
    expect(promiseForWish([day], { conceptId: "swim", label: "x" }, T0, "2026-11-09")?.id).toBe("d");
    expect(promiseForWish([day], { label: " schwimmbad " }, T0, "2026-11-09")?.id).toBe("d");
    expect(promiseForWish([day], { label: "Zoo" }, T0, "2026-11-09")).toBeNull();
    expect(anticipationLine(day, T0, "2026-11-09")).toEqual({ key: "live:promise.joy.day", vars: { label: "Schwimmbad", weekday: 0 } });
  });
});

describe("plan change explanation", async () => {
  const m = await import("./wishPromise");
  const base = { id: "a", conceptId: null, label: "Schwimmen", kind: "day" as const, startedAt: "2026-11-09T08:00:00Z", targetAt: null, targetDate: "2026-11-11", pausedAt: null, status: "active" as const, messageId: null };
  const now = Date.parse("2026-11-09T10:00:00Z");
  it("fresh only within a minute", () => {
    expect(m.isFreshChange({ changeKind: "moved", changedAt: "2026-11-09T09:59:30Z" }, now)).toBe(true);
    expect(m.isFreshChange({ changeKind: "moved", changedAt: "2026-11-09T09:58:00Z" }, now)).toBe(false);
    expect(m.isFreshChange({ changeKind: null, changedAt: "2026-11-09T09:59:30Z" }, now)).toBe(false);
  });
  it("moved pairs the change with the new when", () => {
    const l = m.changeLineFor({ ...base, changeKind: "moved" }, now, "2026-11-09");
    expect(l?.key).toBe("live:promise.change.moved");
    expect(l?.vars.nextKey).toBe("live:promise.bear.day");
    expect(l?.vars.count).toBe(2);
  });
  it("cancelled explains without a new when; no change → nothing", () => {
    expect(m.changeLineFor({ ...base, changeKind: "cancelled" }, now, "2026-11-09")?.key).toBe("live:promise.change.cancelled");
    expect(m.changeLineFor(base, now, "2026-11-09")).toBeNull();
    const r = m.changeLineFor({ ...base, changeKind: "cancelled", replacementLabel: "Badewanne" }, now, "2026-11-09");
    expect(r?.key).toBe("live:promise.change.replaced");
    expect(r?.vars.replacement).toBe("Badewanne");
  });
});

import { timerBadge } from "./wishPromise";
describe("timerBadge", () => {
  const t = (min: number) => base({ ...startTimer(T0, min) });
  it("shows rough minutes while running", () => {
    expect(timerBadge(t(20), T0)).toEqual({ unit: "minutes", value: 20 });
  });
  it("says due once the sand is through", () => {
    expect(timerBadge(t(20), T0 + 21 * 60_000)).toEqual({ unit: "due" });
  });
  it("says paused while paused", () => {
    expect(timerBadge({ ...t(20), pausedAt: new Date(T0).toISOString() }, T0 + 60 * 60_000)).toEqual({ unit: "paused" });
  });
});

import { replacedWishToday } from "./wishPromise";
describe("gentle no with alternative", () => {
  const today = "2026-11-09";
  const declined = base({ status: "cancelled", changeKind: "cancelled", changedAt: new Date(T0).toISOString(), replacementLabel: "Baden", replacementConceptId: "baden" });
  it("finds today's declined wish by concept", () => {
    expect(replacedWishToday([declined], { conceptId: "c", label: "x" }, today)?.replacementLabel).toBe("Baden");
  });
  it("ignores a decline from yesterday", () => {
    expect(replacedWishToday([declined], { conceptId: "c", label: "x" }, "2026-11-10")).toBeNull();
  });
  it("ignores a plain cancel without alternative", () => {
    expect(replacedWishToday([{ ...declined, replacementLabel: null }], { label: "Schwimmbad" }, today)).toBeNull();
  });
});

describe("gentle no with a when", () => {
  const base = { conceptId: "schwimmbad", label: "Schwimmbad", startedAt: "2026-11-10T08:00:00Z", targetAt: null, targetDate: null, targetTime: null, pausedAt: null, messageId: "m1", changedAt: "2026-11-10T08:00:00Z" } as const;
  const no = { ...base, id: "a", kind: "timer", status: "cancelled", changeKind: "cancelled", replacementConceptId: "baden", replacementLabel: "Baden" } as unknown as WishPromise;
  it("says the hourglass when the alternative got one", () => {
    const alt = { ...base, id: "b", conceptId: "baden", label: "Baden", kind: "timer", status: "active", changeKind: null, replacementConceptId: null, replacementLabel: null } as unknown as WishPromise;
    expect(gentleNoLine(no, [no, alt], "2026-11-10").key).toBe("live:promise.change.replacedTimer");
  });
  it("says the weekday for another day", () => {
    const alt = { ...base, id: "b", conceptId: "baden", label: "Baden", kind: "day", targetDate: "2026-11-11", status: "active", changeKind: null, replacementConceptId: null, replacementLabel: null } as unknown as WishPromise;
    expect(gentleNoLine(no, [no, alt], "2026-11-10")).toMatchObject({ key: "live:promise.change.replacedDay", vars: { weekday: 3 } });
  });
  it("defaults to next and remembers the chosen alternative", () => {
    expect(gentleNoLine(no, [no], "2026-11-10").key).toBe("live:promise.change.replaced");
    expect(recentAlternatives([no])).toEqual(["baden"]);
    expect(gentleNoForMessage([no], "m1")?.id).toBe("a");
  });
});

import { describe as d2, it as i2, expect as e2 } from "vitest";
import { extendTimer as ext, sandFraction as frac, changeLineFor as cl } from "./wishPromise";
d2("hourglass extension keeps the sand level", () => {
  const T = Date.parse("2026-11-14T10:00:00Z");
  const p = { startedAt: new Date(T - 10 * 60_000).toISOString(), targetAt: new Date(T + 10 * 60_000).toISOString(), pausedAt: null };
  i2("adds the chosen minutes to the remaining time", () => {
    e2(Date.parse(ext(p, T, 7).targetAt)).toBe(T + 17 * 60_000);
  });
  i2("level stays at 50% right after adding 30 minutes", () => {
    const n = { ...p, ...ext(p, T, 30) };
    e2(frac(n, T)).toBeCloseTo(0.5, 5);
  });
  i2("announced hourglass change speaks no minutes", () => {
    const l = cl({ id: "x", conceptId: null, label: "Auto fahren", kind: "timer", status: "active", messageId: null, targetDate: null, changeKind: "moved", changedAt: new Date(T).toISOString(), ...p } as never, T, "2026-11-14");
    e2(l?.key).toBe("live:promise.change.movedTimer");
  });
});

import { bearLineFor as bl, timerBadge as tb } from "./wishPromise";
describe("timeless hourglass", () => {
  const T = Date.parse("2026-11-14T10:00:00Z");
  const p = { id: "t", conceptId: null, label: "Auto fahren", kind: "timer", status: "active", messageId: null, targetDate: null, pausedAt: null, startedAt: new Date(T).toISOString(), targetAt: new Date(T + 20 * 60_000).toISOString(), timeless: true } as never;
  it("bear speaks no minutes", () => { expect(bl(p, T, "2026-11-14").key).toBe("live:promise.bear.timeless"); });
  it("badge shows no number", () => { expect(tb(p, T)).toEqual({ unit: "running" }); });
});

import { pauseDurationFor as _pdf, pauseUntil as _pu } from "./wishPromise";
describe("pauseDurationFor", () => {
  const all = ["today", "week", "month", "threeMonths", "summer", "open"] as const;
  it("recovers an open-ended pause instead of falling back to today", () => {
    expect(_pdf(null, "2026-11-14", all)).toBe("open");
  });
  it("recovers a one-week pause", () => {
    expect(_pdf(_pu("week", "2026-11-14"), "2026-11-14", all)).toBe("week");
  });
});
