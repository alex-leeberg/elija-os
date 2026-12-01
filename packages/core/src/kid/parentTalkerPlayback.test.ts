import { describe, expect, it } from "vitest";

import { decideParentTalkerPlayback } from "./parentTalkerPlayback";

const base = {
  ageMs: 10_000,
  hasVoice: true,
  muted: false,
  sameDeviceKidView: false,
  demo: false,
  alreadyHandled: false,
  audioUnlocked: true,
  visible: true,
};
const MIN = 60_000;

describe("decideParentTalkerPlayback", () => {
  it("plays a fresh sentence aloud", () => {
    expect(decideParentTalkerPlayback(base)).toBe("autoplay");
  });
  it("still autoplays at exactly 2 minutes", () => {
    expect(decideParentTalkerPlayback({ ...base, ageMs: 2 * MIN })).toBe("autoplay");
  });
  it("offers a banner between 2 and 10 minutes", () => {
    expect(decideParentTalkerPlayback({ ...base, ageMs: 5 * MIN })).toBe("banner_tap");
  });
  it("is chat-only after 10 minutes", () => {
    expect(decideParentTalkerPlayback({ ...base, ageMs: 10 * MIN + 1 })).toBe("chat_only");
  });
  it("shows a tap banner when the device blocks sound", () => {
    expect(decideParentTalkerPlayback({ ...base, audioUnlocked: false })).toBe("banner_tap");
  });
  it("holds the sentence when the parent muted the talker", () => {
    expect(decideParentTalkerPlayback({ ...base, muted: true })).toBe("banner_held");
  });
  it("never plays twice on one device", () => {
    expect(decideParentTalkerPlayback({ ...base, alreadyHandled: true })).toBe("chat_only");
  });
  it("stays silent when the Kid View is open on the same device", () => {
    expect(decideParentTalkerPlayback({ ...base, sameDeviceKidView: true })).toBe("chat_only");
  });
  it("stays silent in the public demo", () => {
    expect(decideParentTalkerPlayback({ ...base, demo: true })).toBe("chat_only");
  });
  it("is chat-only without a voice clip", () => {
    expect(decideParentTalkerPlayback({ ...base, hasVoice: false })).toBe("chat_only");
  });
  it("offers instead of playing in a hidden tab", () => {
    expect(decideParentTalkerPlayback({ ...base, visible: false })).toBe("banner_tap");
  });
  it("holds the sentence during the adult's quiet hours", () => {
    expect(decideParentTalkerPlayback({ ...base, quietHours: true })).toBe("banner_held");
  });
  it("still plays an urgent sentence during quiet hours", () => {
    expect(decideParentTalkerPlayback({ ...base, quietHours: true, urgent: true })).toBe("autoplay");
  });
});
