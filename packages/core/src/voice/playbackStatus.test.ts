import { describe, expect, it } from "vitest";

import {
  IDLE_VOICE_PLAYBACK,
  finishVoicePlayback,
  interruptVoicePlayback,
  queueVoicePlayback,
  startVoicePlayback,
} from "./playbackStatus";

describe("voice playback status", () => {
  it("moves an accepted line from queued to playing to idle", () => {
    const queued = queueVoicePlayback(IDLE_VOICE_PLAYBACK, "railBear");
    const playing = startVoicePlayback(queued, queued.token);
    expect(queued).toMatchObject({ phase: "queued", source: "railBear" });
    expect(playing).toMatchObject({ phase: "playing", source: "railBear" });
    expect(finishVoicePlayback(playing, queued.token)).toMatchObject({
      phase: "idle",
      source: null,
    });
  });

  it("ignores a stale ending after a newer child line takes priority", () => {
    const bear = queueVoicePlayback(IDLE_VOICE_PLAYBACK, "railBear");
    const child = queueVoicePlayback(interruptVoicePlayback(bear), "talker");
    expect(finishVoicePlayback(child, bear.token)).toEqual(child);
  });

  it("clears queued playback on interruption", () => {
    const queued = queueVoicePlayback(IDLE_VOICE_PLAYBACK, "railParent");
    expect(interruptVoicePlayback(queued)).toMatchObject({ phase: "idle", source: null });
  });
});