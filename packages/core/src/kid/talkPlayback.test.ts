import { describe, expect, it, vi } from "vitest";

import { TALK_SERVER_FALLBACK_MS, TALK_SPEAKING_MIN_MS, raceVoiceTimeout, runTalkSpeak, talkSpeakingHoldMs } from "./talkPlayback";

describe("talkSpeakingHoldMs", () => {
  it("holds the highlight for the rest of the minimum time", () => {
    expect(talkSpeakingHoldMs(0)).toBe(TALK_SPEAKING_MIN_MS);
    expect(talkSpeakingHoldMs(400)).toBe(TALK_SPEAKING_MIN_MS - 400);
  });

  it("does not hold at all when speaking already took longer", () => {
    expect(talkSpeakingHoldMs(2000)).toBe(0);
  });

  it("is shorter when the child asked for less motion", () => {
    expect(talkSpeakingHoldMs(0, true)).toBeLessThan(TALK_SPEAKING_MIN_MS);
  });

  it("treats a nonsense elapsed time as zero", () => {
    expect(talkSpeakingHoldMs(-500)).toBe(TALK_SPEAKING_MIN_MS);
  });
});

describe("runTalkSpeak — the child always gets the screen back", () => {
  it("reports a spoken sentence", async () => {
    await expect(runTalkSpeak(() => Promise.resolve())).resolves.toBe("spoken");
  });

  it("reports a failure instead of throwing", async () => {
    await expect(runTalkSpeak(() => Promise.reject(new Error("offline")))).resolves.toBe("failed");
  });

  it("gives up when the voice never answers", async () => {
    await expect(runTalkSpeak(() => new Promise<void>(() => {}), 10)).resolves.toBe("failed");
  });

  it("accepts a plain call without a promise", async () => {
    let called = false;
    await expect(
      runTalkSpeak(() => {
        called = true;
      }),
    ).resolves.toBe("spoken");
    expect(called).toBe(true);
  });

  it("treats 'there was no sound' as a failure the child can retry", async () => {
    await expect(runTalkSpeak(() => false)).resolves.toBe("failed");
    await expect(runTalkSpeak(() => Promise.resolve(false))).resolves.toBe("failed");
    await expect(runTalkSpeak(() => Promise.resolve(true))).resolves.toBe("spoken");
  });
});


import { talkTileVisual } from "./talkPlayback";
describe("talkTileVisual", () => {
  it("spinner after tap until sound starts", () => expect(talkTileVisual(true, false)).toBe("loading"));
  it("speaking once sound plays", () => expect(talkTileVisual(true, true)).toBe("speaking"));
  it("idle when not tapped", () => expect(talkTileVisual(false, true)).toBe("idle"));
});

describe("raceVoiceTimeout", () => {
  it("returns the value when the server answers in time", async () => {
    const r = await raceVoiceTimeout(Promise.resolve(7), 50);
    expect(r).toEqual({ timedOut: false, value: 7 });
  });
  it("times out after 3.5 s so the device voice can speak", async () => {
    vi.useFakeTimers();
    const p = raceVoiceTimeout(new Promise<number>(() => {}), TALK_SERVER_FALLBACK_MS);
    vi.advanceTimersByTime(3500);
    await expect(p).resolves.toEqual({ timedOut: true });
    vi.useRealTimers();
  });
});
