/**
 * elijaAudio — the whole sensory sound layer of the kid view.
 *
 * First principles for children with high support needs:
 *  - the SAME event always makes the SAME sound (no variation, no randomness)
 *  - every sound is short (<= 300ms), quiet and warm (no shrill highs)
 *  - there is no reward jackpot: feedback confirms, it never excites
 *
 * The four tactile sounds ship as tiny local files in `public/sfx` so the kid
 * view also sounds right OFFLINE — nothing is generated at runtime. If a file
 * cannot be decoded (very old browser, blocked range request) we fall back to
 * the deterministic WebAudio synthesis that shipped before.
 */
import { needsMediaReunlock } from "@elija-os/core/kid/parentTalk";
import { createSpeakerQueue, type SpeakerJob, type SpeakerOutcome } from "../../../packages/core/src/voice/speakerQueue";
import { recordVoiceEvent, type VoiceEvent } from "@/lib/voice/voiceEventLog";
import { isExperienceEmbed } from "@/lib/demo/experienceEmbed";
import { audibleClipRange } from "@elija-os/core/voice/audioJoin";

let audioContext: AudioContext | null = null;
let velcroBuffer: AudioBuffer | null = null;
let muted = false;

export type ElijaSoundName = "velcro" | "latch" | "clack" | "tap";

const SOUND_FILES: Record<ElijaSoundName, string> = {
  velcro: "/sfx/velcro.mp3",
  latch: "/sfx/latch.mp3",
  clack: "/sfx/clack.mp3",
  tap: "/sfx/tap.mp3",
};

/** Fixed, deliberately low gains — never loud enough to startle. */
const SOUND_GAIN: Record<ElijaSoundName, number> = {
  velcro: 0.35,
  latch: 0.3,
  clack: 0.45,
  tap: 0.25,
};

const sampleBuffers = new Map<ElijaSoundName, AudioBuffer>();
const samplePending = new Map<ElijaSoundName, Promise<AudioBuffer | null>>();

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  audioContext ??= new AudioContextClass();
  return audioContext;
}

/** The kid view's speaker toggle mutes the tactile sounds as well. */
export function setElijaAudioMuted(next: boolean) {
  muted = next;
}

export function isElijaAudioMuted() {
  return muted;
}

async function loadSample(name: ElijaSoundName): Promise<AudioBuffer | null> {
  const cached = sampleBuffers.get(name);
  if (cached) return cached;
  const pending = samplePending.get(name);
  if (pending) return pending;

  const context = getAudioContext();
  if (!context) return null;

  const task = (async () => {
    try {
      const response = await fetch(SOUND_FILES[name]);
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(bytes);
      sampleBuffers.set(name, buffer);
      return buffer;
    } catch {
      return null;
    } finally {
      samplePending.delete(name);
    }
  })();
  samplePending.set(name, task);
  return task;
}

/**
 * Unlock + preload. iPad Safari only allows audio from a gesture, so the kid
 * canvas calls this on the very first touch anywhere.
 */
export async function primeElijaAudio() {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === "suspended") await context.resume();
  velcroBuffer ??= createVelcroBuffer(context);
  await Promise.all(
    (Object.keys(SOUND_FILES) as ElijaSoundName[]).map((name) => loadSample(name)),
  );
}

/* ── The one shared speaker for every spoken line ─────────────────────────
 * iPad Safari unlocks sound per <audio> element: only an element that once
 * played inside a real gesture (finger LIFTED, click, key) may play later
 * without one. So the Kid View owns exactly ONE element; every bear line and
 * every parent message swaps its `src`. A fresh `new Audio()` per message was
 * refused every time, no matter how often the child had tapped before.
 */
let mediaElement: HTMLAudioElement | null = null;
let mediaUnlocked = false;
let silentUrl: string | null = null;
let unlockInstalled = false;

function silentClipUrl(): string {
  if (silentUrl) return silentUrl;
  const samples = 800; // 0.1 s, 8 kHz, 8-bit mono silence
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  write(36, "data");
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i += 1) view.setUint8(44 + i, 128);
  silentUrl = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
  return silentUrl;
}

const speaker = createSpeakerQueue();

/** Night cap for every spoken line (0..1), independent of the device volume slider. */
let speechVolumeCap = 1;
export function setElijaSpeechVolumeCap(cap: number) {
  speechVolumeCap = Math.max(0, Math.min(1, cap));
  if (mediaElement) mediaElement.volume = speechVolumeCap;
}

export function cancelSpeakerOwner(owner: object) { speaker.cancelOwner(owner); }
/** A finished card must not be announced again: drop its waiting "Jetzt X." taps. */
export function cancelWaitingSpeech(kind: SpeakerJob["kind"], text: string, reason: string) { speaker.cancelWaitingKey(`${kind}:${text}`, reason); }

/** Every spoken source uses this atomic queue; logging never delays sound. */
export function enqueueElijaSpeech(job: Omit<SpeakerJob, "report"> & {
  event: Omit<VoiceEvent, "outcome" | "reason">;
  onOutcome?: (outcome: SpeakerOutcome) => void;
}): Promise<SpeakerOutcome> {
  const trig = job.event.trigger;
  if (typeof window !== "undefined" && job.event.text && isExperienceEmbed()) {
    try {
      window.parent.postMessage(
        { type: "elija-exp-speech", speaker: job.kind === "talker" ? "talker" : "bear", text: job.event.text },
        window.location.origin,
      );
    } catch { /* ignore cross-origin or detached frame */ }
  }
  return speaker.enqueue({
    ...job,
    dedupeKey: job.dedupeKey ?? (job.event.text ? `${job.kind}:${job.event.text}` : null),
    protected: job.protected ?? (job.kind === "parent_audio" || trig === "done" || trig === "announce"),
    report: (outcome, reason) => {
    recordVoiceEvent({
      origin: job.sender ?? (job.event.kind === "preview" ? "preview" : job.kind === "bear" ? "plan" : job.kind === "talker" ? "child" : "parent"),
      targets: job.target?.kind === "devices" ? job.target.deviceIds : null,
      ...job.event, outcome: outcome === "blocked" ? "failed" : outcome, reason: reason ?? (outcome === "blocked" ? "browser blocked audio" : null) });
    if (outcome !== "queued") job.onOutcome?.(outcome);
  } });
}

/** Decode every building block before starting, then schedule a single buffer.
 * This stays inside the existing speaker slot; no second queue or Audio element.
 * Unsupported/locked WebAudio falls back to the shared media channel.
 */
async function playJoinedSpeech(
  signal: AbortSignal,
  urls: readonly string[],
  options: { onStart?: () => void; allowed?: () => "allowed" | "muted" | "skipped" },
): Promise<SpeakerOutcome | null> {
  const context = getAudioContext();
  if (!context || context.state !== "running") return null;
  const controller = new AbortController();
  const abortFetch = () => controller.abort();
  signal.addEventListener("abort", abortFetch, { once: true });
  const timeout = setTimeout(abortFetch, 6_000);
  let buffers: AudioBuffer[];
  try {
    buffers = await Promise.all(urls.map(async (url) => {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("voice-clip-unreachable");
      return context.decodeAudioData(await response.arrayBuffer());
    }));
  } catch {
    return signal.aborted ? "interrupted" : null;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abortFetch);
    controller.abort();
  }
  if (signal.aborted) return "interrupted";
  const permission = options.allowed?.() ?? "allowed";
  if (permission !== "allowed") return permission;
  if (context.state !== "running") return null;
  const ranges = buffers.map((buffer) => audibleClipRange(
    Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel)), buffer.sampleRate,
  ));
  const length = ranges.reduce((total, range) => total + range.end - range.start, 0);
  if (!length) return null;
  const channels = Math.max(...buffers.map((buffer) => buffer.numberOfChannels));
  const joined = context.createBuffer(channels, length, context.sampleRate);
  let offset = 0;
  for (const [index, buffer] of buffers.entries()) {
    const range = ranges[index];
    if (!range) return null;
    for (let channel = 0; channel < channels; channel += 1) {
      joined.getChannelData(channel).set(buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1)).subarray(range.start, range.end), offset);
    }
    offset += range.end - range.start;
  }
  return new Promise((resolve) => {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = joined;
    source.connect(gain);
    gain.connect(context.destination);
    let settled = false;
    const finish = (outcome: SpeakerOutcome | null) => {
      if (settled) return;
      settled = true;
      clearInterval(policyTimer);
      clearTimeout(watchdog);
      signal.removeEventListener("abort", abort);
      source.onended = null;
      try { source.stop(); } catch { /* already stopped */ }
      source.disconnect();
      gain.disconnect();
      resolve(outcome);
    };
    const abort = () => finish("interrupted");
    const policyTimer = setInterval(() => {
      const allowed = options.allowed?.() ?? "allowed";
      if (allowed !== "allowed") finish(allowed);
      else if (context.state !== "running") finish("blocked");
      else gain.gain.setValueAtTime(speechVolumeCap, context.currentTime);
    }, 100);
    const watchdog = setTimeout(() => finish("failed"), joined.duration * 1000 + 2500);
    source.onended = () => finish("played");
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) { abort(); return; }
    gain.gain.setValueAtTime(speechVolumeCap, context.currentTime);
    try {
      source.start();
      options.onStart?.();
    } catch { finish(null); }
  });
}

/** Holds the slot through delay, URL loading, every clip and its actual ended event. */
export async function playElijaSpeech(
  signal: AbortSignal,
  resolveUrls: () => Promise<string | readonly string[] | null>,
  options: { delayMs?: number; onStart?: () => void; allowed?: () => "allowed" | "muted" | "skipped" } = {},
): Promise<SpeakerOutcome> {
  if (options.delayMs) {
    await new Promise<void>((resolve) => {
      const finish = () => { clearTimeout(timer); signal.removeEventListener("abort", finish); resolve(); };
      const timer = setTimeout(finish, options.delayMs);
      signal.addEventListener("abort", finish, { once: true });
      if (signal.aborted) finish();
    });
  }
  if (signal.aborted) return "interrupted";
  let input: string | readonly string[] | null;
  const cancelled = new Promise<null>((resolve) => {
    if (signal.aborted) resolve(null);
    else signal.addEventListener("abort", () => resolve(null), { once: true });
  });
  input = await Promise.race([resolveUrls(), cancelled]);
  if (signal.aborted) return "interrupted";
  const allowed = options.allowed?.() ?? "allowed";
  if (allowed !== "allowed") return allowed;
  const urls = typeof input === "string" ? [input] : input;
  if (urls && urls.length > 1) {
    const joined = await playJoinedSpeech(signal, urls, options);
    if (joined !== null) return joined;
  }
  const element = getElijaMediaElement();
  if (!element || !urls?.length) return "failed";
  for (const url of urls) {
    if (signal.aborted) return "interrupted";
    const permission = options.allowed?.() ?? "allowed";
    if (permission !== "allowed") return permission;
    const result = await new Promise<SpeakerOutcome>((resolve) => {
      let settled = false;
      const policyTimer = setInterval(() => {
        const permission = options.allowed?.() ?? "allowed";
        if (permission !== "allowed") finish(permission);
      }, 150);
      // A load/play failure must not wedge the queue. This timeout is removed
      // on playing: a long recording is never truncated by a duration estimate.
      // Blob clips start at once; a remote clip on a dead hotspot gets 6 s.
      let timer = setTimeout(() => finish("failed"), url.startsWith("blob:") ? 2_500 : 6_000);
      const finish = (outcome: SpeakerOutcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInterval(policyTimer);
        element.removeEventListener("playing", playing);
        element.removeEventListener("ended", ended);
        element.removeEventListener("error", error);
        element.removeEventListener("pause", paused);
        signal.removeEventListener("abort", abort);
        if (outcome !== "played") element.pause();
        resolve(outcome);
      };
      const playing = () => {
        clearTimeout(timer);
        // Watchdog: iOS sometimes never fires "ended" after a stall. The line
        // may run its real length plus 2.5 s, then the slot is released so the
        // spotlight and the green wave can never hang.
        const d = Number.isFinite(element.duration) && element.duration > 0 ? element.duration * 1000 : 30_000;
        timer = setTimeout(() => finish(element.ended ? "played" : "failed"), d + 2_500);
        options.onStart?.();
      };
      const ended = () => finish("played");
      const error = () => finish("failed");
      const paused = () => finish(element.ended ? "played" : "interrupted");
      const abort = () => finish("interrupted");
      element.addEventListener("playing", playing);
      element.addEventListener("ended", ended);
      element.addEventListener("error", error);
      signal.addEventListener("abort", abort, { once: true });
      element.muted = false;
      element.volume = speechVolumeCap;
      element.src = url;
      // Install pause after src assignment: source changes can pause an old
      // silent unlock clip but must not complete this new job.
      element.addEventListener("pause", paused);
      void element.play().catch((err: unknown) => finish((err as { name?: string })?.name === "NotAllowedError" ? "blocked" : "failed"));
      if (signal.aborted) abort();
    });
    if (result !== "played") return result;
  }
  return "played";
}

const previewOwner = {};
/** Cancel any currently playing settings/studio preview clip. */
export function stopElijaPreview(): void {
  cancelSpeakerOwner(previewOwner);
}
/** Settings/studio previews: same slot, logged as preview, newest preview replaces the last. */
export function previewElijaClip(url: string | readonly string[], label: string | null = null): Promise<SpeakerOutcome> {
  cancelSpeakerOwner(previewOwner);
  unlockElijaMediaChannel();
  const allowed = () => "allowed" as const;
  return enqueueElijaSpeech({
    owner: previewOwner, sender: "preview", kind: "parent_audio", allowed,
    event: { kind: "preview", source: "parent", trigger: "voice_preview", itemId: null, text: label },
    play: (signal) => playElijaSpeech(signal, async () => url, { allowed }),
  });
}
export function previewElijaDeviceVoice(text: string, locale: string): Promise<SpeakerOutcome> {
  cancelSpeakerOwner(previewOwner);
  const allowed = () => "allowed" as const;
  return enqueueElijaSpeech({
    owner: previewOwner, sender: "preview", kind: "parent_audio", allowed,
    event: { kind: "preview", source: "parent", trigger: "read_aloud", itemId: null, text },
    play: (signal) => playElijaDeviceVoice(signal, text, locale.startsWith("de") ? "de-DE" : "en"),
  });
}

/** Device-voice fallback shares the same slot and cancellation contract. */
export function playElijaDeviceVoice(signal: AbortSignal, text: string, locale: string): Promise<SpeakerOutcome> {
  if (signal.aborted) return Promise.resolve("interrupted");
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve("failed");
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale === "en" ? "en-US" : locale;
    utterance.rate = 0.95;
    utterance.volume = speechVolumeCap;
    let settled = false;
    // Watchdog: iOS may refuse speech silently (no start, no end). No start
    // within 2.5 s → released; a started line gets ~120 ms per character + 2.5 s.
    let timer = setTimeout(() => { window.speechSynthesis.cancel(); finish("failed"); }, 2_500);
    const finish = (outcome: SpeakerOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      resolve(outcome);
    };
    const abort = () => { window.speechSynthesis.cancel(); finish("interrupted"); };
    utterance.onstart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { window.speechSynthesis.cancel(); finish("played"); }, 2_500 + text.length * 120);
    };
    utterance.onend = () => finish("played");
    utterance.onerror = () => finish("failed");
    signal.addEventListener("abort", abort, { once: true });
    window.speechSynthesis.speak(utterance);
  });
}

/** The shared speaker element (browser only). */
export function getElijaMediaElement(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!mediaElement) {
    mediaElement = new Audio();
    mediaElement.preload = "auto";
    mediaElement.setAttribute("playsinline", "");
    // Demo Experience sound switch reaches the detached speaker element through this handle.
    (window as Window & { __elijaMedia?: HTMLAudioElement }).__elijaMedia = mediaElement;
    if ((window as Window & { __expMuted?: boolean }).__expMuted) mediaElement.muted = true;
    mediaElement.addEventListener("playing", () => {
      mediaUnlocked = true;
    });
  }
  return mediaElement;
}

export function isElijaMediaUnlocked() {
  return mediaUnlocked;
}

/**
 * Call from inside a gesture handler. Plays a tenth of a second of silence on
 * the shared element (never while a real line is playing) and resumes the
 * sound context, so later lines may start without a touch.
 */
export function unlockElijaMediaChannel() {
  const context = getAudioContext();
  if (context && context.state !== "running") void context.resume().catch(() => {});
  const element = getElijaMediaElement();
  if (!element || !element.paused || speaker.busy()) return;
  if (!needsMediaReunlock({ unlocked: mediaUnlocked, pageHidden: document.hidden, contextState: context?.state })) return;
  try {
    element.onplaying = null;
    element.onended = null;
    element.onerror = null;
    element.muted = false;
    element.src = silentClipUrl();
    void element.play().catch(() => {});
  } catch {
    /* nothing to unlock on this device */
  }
}

/**
 * Listens for the gestures Safari actually accepts for sound (touchend, click,
 * key) — `pointerdown`/`touchstart` do NOT count. Re-arms after the page was
 * hidden, because Safari re-locks sound after a tab switch or screen lock.
 */
export function installElijaMediaUnlock() {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const unlock = () => unlockElijaMediaChannel();
  (window as Window & { __expUnlock?: () => void }).__expUnlock = unlock;
  for (const type of ["touchend", "click", "keydown"] as const) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") mediaUnlocked = false;
  });
}

function playSample(name: ElijaSoundName): boolean {
  if (muted) return true; // muted counts as "handled": no fallback beep either
  const context = getAudioContext();
  const buffer = sampleBuffers.get(name);
  if (!context || !buffer) {
    // Warm the cache for the next tap; this one falls back to synthesis.
    void loadSample(name);
    return false;
  }
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  gain.gain.setValueAtTime(SOUND_GAIN[name], context.currentTime);
  source.connect(gain);
  gain.connect(context.destination);
  source.start();
  return true;
}

/** Peeling the card off the board. */
export function playVelcroDrag() {
  if (playSample("velcro")) return;
  if (muted) return;
  const context = getAudioContext();
  if (!context) return;
  velcroBuffer ??= createVelcroBuffer(context);

  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();

  source.buffer = velcroBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(520, context.currentTime);
  gain.gain.setValueAtTime(0.045, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.16);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  source.start();
}

/** The slot flap tips open as the card comes close. */
export function playSlotOpen() {
  if (playSample("latch")) return;
  playToneSequence([{ frequency: 220, start: 0, duration: 0.09, gain: 0.03 }]);
}

/** The card is in: one warm, low "clack" and then silence. */
export function playSlotClose() {
  if (playSample("clack")) return;
  playToneSequence([{ frequency: 146.83, start: 0, duration: 0.14, gain: 0.05 }]);
}

/** Every control in the kid view shares ONE quiet tap. */
export function playControlTap() {
  if (playSample("tap")) return;
  playToneSequence([{ frequency: 392, start: 0, duration: 0.06, gain: 0.03 }]);
}

export function playSuccessPing() {
  if (muted) return;
  playToneSequence([
    { frequency: 392, start: 0, duration: 0.12, gain: 0.055 },
    { frequency: 523.25, start: 0.1, duration: 0.18, gain: 0.05 },
  ]);
}

export function playTimerUnlockChime() {
  if (muted) return;
  playToneSequence([
    { frequency: 329.63, start: 0, duration: 0.28, gain: 0.04 },
    { frequency: 440, start: 0.04, duration: 0.32, gain: 0.035 },
  ]);
}

/** A short, gentle device buzz — only where the platform supports it. */
export function pulseElijaHaptics(pattern: number | number[] = 12) {
  if (typeof navigator === "undefined") return;
  if (typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* platform refused — never a problem worth surfacing */
  }
}

function createVelcroBuffer(context: AudioContext) {
  const duration = 0.18;
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    const envelope = 1 - i / data.length;
    // Deterministic pseudo-noise: the same tactile event always sounds alike.
    const grain = Math.sin(i * 12.9898) * 43758.5453;
    const noise = (grain - Math.floor(grain)) * 2 - 1;
    data[i] = noise * envelope * 0.6;
  }
  return buffer;
}

function playToneSequence(
  tones: Array<{ frequency: number; start: number; duration: number; gain: number }>,
) {
  if (muted) return;
  const context = getAudioContext();
  if (!context) return;

  tones.forEach((tone) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + tone.start;
    const end = start + tone.duration;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(tone.frequency, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(tone.gain, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, end);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  });
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
