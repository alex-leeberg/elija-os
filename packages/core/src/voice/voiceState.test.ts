import { describe, expect, it } from "vitest";

import { needsRecording, nextVoiceState, parseVoiceState } from "./voiceState";

describe("voiceState", () => {
  it("is missing while nothing was ever recorded", () => {
    expect(nextVoiceState({ label: "Auto fahren", voiceLabel: null })).toBe("missing");
    expect(nextVoiceState({ label: "Auto fahren", voiceLabel: "  " })).toBe("missing");
  });

  it("is ready when the recording matches the current name", () => {
    expect(nextVoiceState({ label: "Auto fahren", voiceLabel: "Auto fahren" })).toBe("ready");
    // Whitespace noise must not invalidate a perfectly good recording.
    expect(nextVoiceState({ label: " Auto  fahren ", voiceLabel: "Auto fahren" })).toBe("ready");
  });

  it("goes stale as soon as the activity is renamed", () => {
    expect(nextVoiceState({ label: "Bus fahren", voiceLabel: "Auto fahren" })).toBe("stale");
  });

  it("treats an emptied name as missing, never as ready", () => {
    expect(nextVoiceState({ label: "", voiceLabel: "Auto fahren" })).toBe("missing");
  });

  it("parses unknown column values conservatively", () => {
    expect(parseVoiceState("ready")).toBe("ready");
    expect(parseVoiceState("stale")).toBe("stale");
    expect(parseVoiceState(null)).toBe("missing");
    expect(parseVoiceState("weird")).toBe("missing");
  });

  it("knows which states still need a recording run", () => {
    expect(needsRecording("missing")).toBe(true);
    expect(needsRecording("stale")).toBe(true);
    expect(needsRecording("ready")).toBe(false);
  });
});
