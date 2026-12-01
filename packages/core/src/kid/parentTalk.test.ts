import { describe, expect, it } from "vitest";

import { bearPromiseWheelOptions, bearWheelOptions, parentTalkStatus, shouldKidPlay, PARENT_TALK_SOURCE } from "./parentTalk";
import type { WishPromise } from "./wishPromise";

const t0 = Date.parse("2026-10-07T10:00:00Z");
const created = new Date(t0).toISOString();

describe("parentTalkStatus", () => {
  it("is queued while fresh and unplayed", () => {
    expect(parentTalkStatus(created, { source: PARENT_TALK_SOURCE }, t0 + 30_000)).toBe("queued");
  });
  it("becomes missed after two minutes", () => {
    expect(parentTalkStatus(created, {}, t0 + 121_000)).toBe("missed");
  });
  it("played wins over age", () => {
    expect(parentTalkStatus(created, { played_at: created }, t0 + 999_000)).toBe("played");
  });
  it("reports a blocked autoplay as needs_tap", () => {
    expect(parentTalkStatus(created, { needs_tap_at: created }, t0 + 1000)).toBe("needs_tap");
  });
});

describe("shouldKidPlay", () => {
  const row = { id: "a", createdAt: created, metadata: { source: PARENT_TALK_SOURCE } };
  it("plays a fresh parent message once", () => {
    expect(shouldKidPlay(row, t0 + 1000, new Set())).toBe(true);
    expect(shouldKidPlay(row, t0 + 1000, new Set(["a"]))).toBe(false);
  });
  it("never plays child sentences or stale messages", () => {
    expect(shouldKidPlay({ ...row, metadata: { source: "kid_talker" } }, t0, new Set())).toBe(false);
    expect(shouldKidPlay(row, t0 + 180_000, new Set())).toBe(false);
  });
});

describe("bearWheelOptions", () => {
  it("starts with the current activity and anchors later ones in the present", () => {
    const options = bearWheelOptions("Garten", ["Auto fahren", "Essen"], "de");
    expect(options[0]?.targetIndex).toBe(0);
    expect(options[0]?.text).toContain("Garten");
    expect(options[1]?.text).toContain("Garten");
    expect(options[1]?.text).toContain("Auto fahren");
    expect(options).toHaveLength(3);
  });
  it("is empty without an active activity", () => {
    expect(bearWheelOptions(null, ["Essen"], "de")).toEqual([]);
  });
});

describe("bearPromiseWheelOptions", () => {
  const base: WishPromise = {
    id: "p1",
    conceptId: "c1",
    messageId: null,
    label: "Baden",
    kind: "timer",
    status: "active",
    startedAt: "2026-10-07T09:50:00Z",
    targetAt: "2026-10-07T10:15:00Z",
    pausedAt: null,
    targetDate: null,
    targetTime: null,
    pauseReason: null,
    changeKind: null,
    changedAt: null,
  };

  it("appends active timer, day promise and pause with their kinds and skips closed ones", () => {
    const list: WishPromise[] = [
      base,
      { ...base, id: "p2", label: "Zoo", kind: "day", targetAt: null, targetDate: "2026-10-08" },
      { ...base, id: "p3", label: "Schwimmbad", kind: "pause", targetAt: null, targetDate: "2026-10-10", pauseReason: "closed" },
      { ...base, id: "p4", label: "Alt", status: "done" },
    ];
    const opts = bearPromiseWheelOptions(list, t0, "2026-10-07", (l) => `${l.key}:${l.vars["label"] ?? ""}`);
    expect(opts.map((o) => [o.key, o.promiseKind, o.promiseLabel, o.activeLabel])).toEqual([
      ["promise:p1", "timer", "Baden", null],
      ["promise:p2", "day", "Zoo", null],
      ["promise:p3", "pause", "Schwimmbad", null],
    ]);
  });
});

import {
  isAllowedParentAudioMime,
  isParentAudioDue,
  normalizeFavoriteTitle,
  parentAudioDaysLeft,
} from "./parentTalk";

describe("parent voice messages", () => {
  const day = 24 * 60 * 60_000;
  it("accepts only audio formats", () => {
    expect(isAllowedParentAudioMime("audio/mp4")).toBe(true);
    expect(isAllowedParentAudioMime("audio/webm;codecs=opus")).toBe(true);
    expect(isAllowedParentAudioMime("image/png")).toBe(false);
    expect(isAllowedParentAudioMime("")).toBe(false);
  });
  it("deletes unpinned messages after 30 days", () => {
    expect(parentAudioDaysLeft(created, {}, t0 + day)).toBe(29);
    expect(isParentAudioDue(created, {}, t0 + 29 * day)).toBe(false);
    expect(isParentAudioDue(created, {}, t0 + 30 * day)).toBe(true);
  });
  it("never deletes favourites", () => {
    expect(parentAudioDaysLeft(created, { favorite_title: "Gute Nacht" }, t0 + 99 * day)).toBeNull();
    expect(isParentAudioDue(created, { favorite_title: "Gute Nacht" }, t0 + 99 * day)).toBe(false);
  });
  it("restarts the 30 days when a favourite is unpinned", () => {
    const unpinned = new Date(t0 + 60 * day).toISOString();
    expect(parentAudioDaysLeft(created, { retention_from: unpinned }, t0 + 61 * day)).toBe(29);
  });
  it("requires a title for a favourite", () => {
    expect(normalizeFavoriteTitle("   ")).toBeNull();
    expect(normalizeFavoriteTitle("  Ich  komme gleich ")).toBe("Ich komme gleich");
  });
});

import { parentTalkDeliveryMode } from "./parentTalk";

describe("parentTalkDeliveryMode", () => {
  it("plays bear and voice messages directly by default", () => {
    expect(parentTalkDeliveryMode("bear", null)).toBe("direct");
    expect(parentTalkDeliveryMode("audio", {})).toBe("direct");
  });
  it("waits for a tap only for the kind the family chose", () => {
    const s = { bearRequiresTap: true, audioRequiresTap: false };
    expect(parentTalkDeliveryMode("bear", s)).toBe("tap");
    expect(parentTalkDeliveryMode("audio", s)).toBe("direct");
    expect(parentTalkDeliveryMode("audio", { audioRequiresTap: true })).toBe("tap");
  });
});

import { classifyPlayFailure, needsMediaReunlock } from "./parentTalk";

describe("classifyPlayFailure", () => {
  it("counts only a refused autoplay as blocked", () => {
    expect(classifyPlayFailure("NotAllowedError")).toBe("blocked");
    expect(classifyPlayFailure("NotSupportedError")).toBe("failed");
    expect(classifyPlayFailure(undefined)).toBe("failed");
  });
});

describe("needsMediaReunlock", () => {
  it("re-unlocks after the page was hidden or the session was interrupted", () => {
    expect(needsMediaReunlock({ unlocked: false, pageHidden: false })).toBe(true);
    expect(needsMediaReunlock({ unlocked: true, pageHidden: true })).toBe(true);
    expect(needsMediaReunlock({ unlocked: true, pageHidden: false, contextState: "interrupted" })).toBe(true);
    expect(needsMediaReunlock({ unlocked: true, pageHidden: false, contextState: "running" })).toBe(false);
  });
});

import { parentBearUtterances } from "./parentTalk";

describe("parentBearUtterances", () => {
  it("splits into the same clips a card tap plays", () => {
    const next = bearWheelOptions("iPad Zeit", ["Fernsehen", "Garten"], "de");
    const n = next[1]!;
    expect(parentBearUtterances(n.text, { active_label: n.activeLabel, target_label: n.targetLabel, target_index: n.targetIndex }, "de")).toHaveLength(2);
    const later = next[2]!;
    const parts = parentBearUtterances(later.text, { active_label: later.activeLabel, target_label: later.targetLabel, target_index: later.targetIndex }, "de");
    expect(parts.join(" ")).toBe(later.text);
  });
  it("falls back to sentence ends without labels", () => {
    expect(parentBearUtterances("Jetzt A. Danach B.", null, "de")).toEqual(["Jetzt A.", "Danach B."]);
  });
});

describe("parentTalkStatus not found", () => {
  it("reports a missing clip honestly instead of waiting for a tap", () => {
    expect(parentTalkStatus(created, { needs_tap_at: created, needs_tap_reason: "unavailable" }, t0 + 1000)).toBe("not_found");
  });
});

import { DEMO_SILENT_PLAY_MS, shouldKidHandleDemoSilent, parentTalkStatus as statusFor, shouldKidPlay as kidPlay } from "./parentTalk";
import { describe as d2, it as i2, expect as e2 } from "vitest";

d2("public demo silent parent talk", () => {
  const created = "2026-10-13T09:00:00.000Z";
  const t0 = Date.parse(created);
  const meta = { source: "parent_talker", kind: "audio", demo_silent: true };
  i2("waits briefly, then reads as played", () => {
    e2(statusFor(created, meta, t0 + 500)).toBe("queued");
    e2(statusFor(created, meta, t0 + DEMO_SILENT_PLAY_MS)).toBe("played");
  });
  i2("never turns into missed", () => {
    e2(statusFor(created, meta, t0 + 10 * 60_000)).toBe("played");
  });
  i2("normal messages are unchanged", () => {
    e2(statusFor(created, { source: "parent_talker" }, t0 + 3 * 60_000)).toBe("missed");
  });
  i2("kid handles a fresh demo message once, never via normal playback", () => {
    const row = { id: "a", createdAt: created, metadata: meta };
    e2(shouldKidHandleDemoSilent(row, t0 + 60_000, new Set())).toBe(true);
    e2(shouldKidHandleDemoSilent(row, t0 + 60_000, new Set(["a"]))).toBe(false);
    e2(shouldKidHandleDemoSilent(row, t0 + 3 * 60_000, new Set())).toBe(false);
    e2(kidPlay(row, t0 + 60_000, new Set())).toBe(false);
  });
});
