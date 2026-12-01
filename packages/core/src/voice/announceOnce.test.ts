import { describe, expect, it } from "vitest";
import { ANNOUNCE_KEEP_MS, claimAnnouncement, nowAnnounceKey, type AnnounceStore } from "./announceOnce";

function memory(): AnnounceStore {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
}

describe("announceOnce", () => {
  it("says a card's 'now' line only once per day", () => {
    const s = memory();
    const key = nowAnnounceKey("2026-11-01", "item-a");
    expect(claimAnnouncement(s, key, 1000)).toBe(true);
    expect(claimAnnouncement(s, key, 5 * 60_000)).toBe(false);
  });

  it("a flip back to the same card does not repeat it", () => {
    const s = memory();
    const a = nowAnnounceKey("d", "a");
    const b = nowAnnounceKey("d", "b");
    expect(claimAnnouncement(s, b, 1)).toBe(true);
    expect(claimAnnouncement(s, a, 2)).toBe(true);
    expect(claimAnnouncement(s, b, 3)).toBe(false);
  });

  it("the same card on another day is announced again", () => {
    const s = memory();
    expect(claimAnnouncement(s, nowAnnounceKey("d1", "a"), 1)).toBe(true);
    expect(claimAnnouncement(s, nowAnnounceKey("d2", "a"), 2)).toBe(true);
  });

  it("forgets claims older than the keep window", () => {
    const s = memory();
    const key = nowAnnounceKey("d", "a");
    claimAnnouncement(s, key, 0);
    expect(claimAnnouncement(s, key, ANNOUNCE_KEEP_MS + 1)).toBe(true);
  });
});

import { claimNowLine, isSameCardFlip } from "./announceOnce";
describe("claimNowLine", () => {
  const mk = () => {
    const m = new Map<string, string>();
    return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) };
  };
  it("announces a new card of the same activity right after the previous one", () => {
    const s = mk();
    expect(claimNowLine(s, { dayKey: "d", itemId: "a" }, 0)).toBe(true);
    expect(claimNowLine(s, { dayKey: "d", itemId: "b" }, 60_000)).toBe(true);
  });
  it("never repeats the same card on the same day (timer, lock, reload)", () => {
    const s = mk();
    expect(claimNowLine(s, { dayKey: "d", itemId: "a" }, 0)).toBe(true);
    expect(claimNowLine(s, { dayKey: "d", itemId: "a" }, 5 * 60_000)).toBe(false);
    expect(claimNowLine(s, { dayKey: "d", itemId: "a" }, 3 * 60 * 60_000)).toBe(false);
  });
});
describe("isSameCardFlip", () => {
  it("flip between identical open copies is silent", () => {
    expect(isSameCardFlip({ prev: { id: "a", activity: "Essen" }, next: { id: "b", activity: "essen " }, prevStillOpen: true })).toBe(true);
  });
  it("same activity after the previous was completed is announced", () => {
    expect(isSameCardFlip({ prev: { id: "a", activity: "Essen" }, next: { id: "b", activity: "Essen" }, prevStillOpen: false })).toBe(false);
  });
  it("different activity is announced", () => {
    expect(isSameCardFlip({ prev: { id: "a", activity: "Essen" }, next: { id: "b", activity: "Musik" }, prevStillOpen: true })).toBe(false);
  });
});

import { shouldAnnounceRemoteDone } from "./announceOnce";
describe("shouldAnnounceRemoteDone (R4)", () => {
  it("parent completed the previous card: say done first", () => {
    expect(shouldAnnounceRemoteDone({ prevId: "a", nextId: "b", locallyDoneId: null, prevCompletedAt: "t" })).toBe(true);
  });
  it("child completed it locally: done was already said", () => {
    expect(shouldAnnounceRemoteDone({ prevId: "a", nextId: "b", locallyDoneId: "a", prevCompletedAt: "t" })).toBe(false);
  });
  it("removed or vetoed card is never called done", () => {
    expect(shouldAnnounceRemoteDone({ prevId: "a", nextId: "b", locallyDoneId: null, prevCompletedAt: null })).toBe(false);
    expect(shouldAnnounceRemoteDone({ prevId: "a", nextId: "b", locallyDoneId: null, prevCompletedAt: "t", prevVetoedAt: "t" })).toBe(false);
  });
});
