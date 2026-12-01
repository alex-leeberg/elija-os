export type VoicePlaybackPhase = "idle" | "queued" | "playing";

export type VoicePlaybackSource = "system" | "railBear" | "railParent" | "talker";

export type VoicePlaybackStatus = {
  phase: VoicePlaybackPhase;
  source: VoicePlaybackSource | null;
  token: number;
};

export const IDLE_VOICE_PLAYBACK: VoicePlaybackStatus = {
  phase: "idle",
  source: null,
  token: 0,
};

export function queueVoicePlayback(
  current: VoicePlaybackStatus,
  source: VoicePlaybackSource,
): VoicePlaybackStatus {
  return { phase: "queued", source, token: current.token + 1 };
}

export function startVoicePlayback(
  current: VoicePlaybackStatus,
  token: number,
): VoicePlaybackStatus {
  return current.token === token ? { ...current, phase: "playing" } : current;
}

export function finishVoicePlayback(
  current: VoicePlaybackStatus,
  token: number,
): VoicePlaybackStatus {
  return current.token === token ? { phase: "idle", source: null, token } : current;
}

export function interruptVoicePlayback(current: VoicePlaybackStatus): VoicePlaybackStatus {
  return { phase: "idle", source: null, token: current.token + 1 };
}