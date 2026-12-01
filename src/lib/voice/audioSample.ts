/**
 * audioSample — turn whatever a parent brings into clean voice material.
 *
 * A family's usable recordings are usually old phone videos, voice memos, or a
 * quick recording in the room. All of it is decoded in the BROWSER and handed on
 * as plain mono WAV, so the server never has to deal with containers or video
 * tracks — and a video upload never sends any picture data anywhere.
 *
 * 22.05 kHz mono is deliberate: it is above what voice cloning needs and keeps
 * a minute of speech small enough for one RPC call.
 */
export const SAMPLE_RATE = 22_050;

/** Longest snippet we keep from one file — beyond this nothing improves. */
export const MAX_SNIPPET_SECONDS = 120;

export type DecodedSample = {
  /** Mono PCM at SAMPLE_RATE. */
  channel: Float32Array;
  seconds: number;
};

function audioContext(): AudioContext {
  const Ctor: typeof AudioContext =
    (window as unknown as { AudioContext: typeof AudioContext }).AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctor();
}

/** Decode any audio- or video-file to mono PCM. Throws when there is no sound. */
export async function decodeToMono(file: Blob): Promise<DecodedSample> {
  const buffer = await file.arrayBuffer();
  const ctx = audioContext();
  try {
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    const source = decoded.getChannelData(0);
    // Mix any further channels in, so a stereo memo keeps both sides.
    const mixed = new Float32Array(source.length);
    mixed.set(source);
    for (let c = 1; c < decoded.numberOfChannels; c += 1) {
      const extra = decoded.getChannelData(c);
      for (let i = 0; i < mixed.length; i += 1) mixed[i] = (mixed[i]! + extra[i]!) / 2;
    }
    const resampled = resample(mixed, decoded.sampleRate, SAMPLE_RATE);
    return { channel: resampled, seconds: resampled.length / SAMPLE_RATE };
  } finally {
    void ctx.close();
  }
}

function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input;
  const ratio = from / to;
  const length = Math.floor(input.length / ratio);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const position = i * ratio;
    const low = Math.floor(position);
    const high = Math.min(input.length - 1, low + 1);
    const weight = position - low;
    out[i] = input[low]! * (1 - weight) + input[high]! * weight;
  }
  return out;
}

/** Cut a range out of decoded material (seconds, clamped to the sample). */
export function cut(
  sample: DecodedSample,
  startSeconds: number,
  endSeconds: number,
): DecodedSample {
  const total = sample.seconds;
  const start = Math.max(0, Math.min(total, startSeconds));
  const end = Math.max(start, Math.min(total, endSeconds, start + MAX_SNIPPET_SECONDS));
  const channel = sample.channel.slice(
    Math.floor(start * SAMPLE_RATE),
    Math.floor(end * SAMPLE_RATE),
  );
  return { channel, seconds: channel.length / SAMPLE_RATE };
}

/** 16-bit mono WAV — the most boringly compatible thing we can upload. */
export function toWav(sample: DecodedSample): Blob {
  const samples = sample.channel;
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return new Blob([bytes], { type: "audio/wav" });
}

/** Base64 without a data-URL prefix — the RPC boundary carries plain data. */
export async function toBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** "1:04" / "0:09" for the snippet list and the recorder. */
export function formatSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}
