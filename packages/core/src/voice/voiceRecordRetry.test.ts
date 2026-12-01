import { describe, expect, it } from "vitest";

import {
  VOICE_RECORD_MAX_ATTEMPTS,
  shouldRetryVoiceRecording,
  voiceRecordFailureState,
} from "./voiceRecordRetry";

describe("voiceRecordRetry", () => {
  it("retries once after the first failure", () => {
    expect(shouldRetryVoiceRecording(1)).toBe(true);
  });

  it("gives up after the last attempt", () => {
    expect(shouldRetryVoiceRecording(VOICE_RECORD_MAX_ATTEMPTS)).toBe(false);
  });

  it("honours a custom attempt budget", () => {
    expect(shouldRetryVoiceRecording(2, 3)).toBe(true);
    expect(shouldRetryVoiceRecording(3, 3)).toBe(false);
  });

  it("marks a definitive failure as missing so the repair button appears", () => {
    expect(voiceRecordFailureState()).toBe("missing");
  });
});
