import { describe, expect, it } from "vitest";

import {
  DONE_DELAY_MS,
  IDLE_SPEECH_STATE,
  NEXT_ANNOUNCE_DELAY_MS,
  TAP_COOLDOWN_MS,
  decideSpeech,
  estimateSpeechMs,
  markFinished,
  markSpeaking,
} from "./speechQueue";

describe("decideSpeech", () => {
  it("waits one second after the completion sound", () => {
    expect(decideSpeech("done", IDLE_SPEECH_STATE, 1_000)).toEqual({
      play: true,
      delayMs: DONE_DELAY_MS,
    });
  });

  it("waits three seconds after the last sentence before announcing the new card", () => {
    const state = markFinished(IDLE_SPEECH_STATE, 10_000);
    expect(decideSpeech("announce", state, 10_500)).toEqual({ play: true, delayMs: 2_500 });
    expect(decideSpeech("announce", state, 14_000)).toEqual({ play: true, delayMs: 0 });
  });

  it("uses the full announce pause when nothing was spoken yet", () => {
    expect(decideSpeech("announce", IDLE_SPEECH_STATE, 5_000)).toEqual({
      play: true,
      delayMs: NEXT_ANNOUNCE_DELAY_MS,
    });
  });

  it("never interrupts a running line — extra taps are dropped", () => {
    const state = markSpeaking(IDLE_SPEECH_STATE, 1_000, 2_000);
    expect(decideSpeech("tap", state, 1_500)).toEqual({ play: false, reason: "busy" });
  });

  it("keeps a short quiet time before the same tap may repeat", () => {
    const state = markFinished(IDLE_SPEECH_STATE, 20_000);
    expect(decideSpeech("tap", state, 20_500)).toEqual({ play: false, reason: "cooldown" });
    expect(decideSpeech("tap", state, 20_000 + TAP_COOLDOWN_MS)).toEqual({
      play: true,
      delayMs: 0,
    });
  });

  it("queues the child's talker line behind a running sentence instead of dropping it", () => {
    const state = markSpeaking(IDLE_SPEECH_STATE, 1_000, 2_000);
    expect(decideSpeech("talker", state, 1_500)).toEqual({ play: true, delayMs: 1_500 });
  });

  it("queues a completion line behind a running sentence plus its own pause", () => {
    const state = markSpeaking(IDLE_SPEECH_STATE, 0, 2_000);
    expect(decideSpeech("done", state, 500)).toEqual({
      play: true,
      delayMs: 1_500 + DONE_DELAY_MS,
    });
  });

  it("plays the talker line immediately when nothing is running", () => {
    expect(decideSpeech("talker", IDLE_SPEECH_STATE, 999)).toEqual({ play: true, delayMs: 0 });
  });

  it("lets the child's own tap cut off whatever the bear is saying", () => {
    const state = markSpeaking(IDLE_SPEECH_STATE, 0, 5_000);
    expect(decideSpeech("childTap", state, 1_000)).toEqual({
      play: true,
      delayMs: 0,
      interrupt: true,
    });
  });

  it("never puts the child's tap on cooldown", () => {
    const state = markFinished(IDLE_SPEECH_STATE, 20_000);
    expect(decideSpeech("childTap", state, 20_100)).toEqual({
      play: true,
      delayMs: 0,
      interrupt: true,
    });
  });
});


describe("markSpeaking / markFinished", () => {
  it("tracks the end of the running line and the last finish time", () => {
    const speaking = markSpeaking(IDLE_SPEECH_STATE, 100, 900);
    expect(speaking.speakingUntil).toBe(1_000);
    const done = markFinished(speaking, 1_010);
    expect(done).toEqual({ speakingUntil: null, lastEndedAt: 1_010 });
  });
});

describe("estimateSpeechMs", () => {
  it("grows with the sentence and always leaves a tail", () => {
    const short = estimateSpeechMs("Jetzt Garten.");
    const long = estimateSpeechMs("Jetzt Garten. Später Buch lesen mit Mama.");
    expect(short).toBeGreaterThan(600);
    expect(long).toBeGreaterThan(short);
  });
});

describe("the child always has right of way", () => {
  it("cuts off a running announcement", () => {
    const speaking = markSpeaking(IDLE_SPEECH_STATE, 1_000, 4_000);
    expect(decideSpeech("childTap", speaking, 2_000)).toEqual({
      play: true,
      delayMs: 0,
      interrupt: true,
    });
  });

  it("never waits out the tap cooldown", () => {
    const justFinished = markFinished(markSpeaking(IDLE_SPEECH_STATE, 0, 500), 600);
    expect(decideSpeech("tap", justFinished, 700).play).toBe(false);
    expect(decideSpeech("childTap", justFinished, 700).play).toBe(true);
  });
});
