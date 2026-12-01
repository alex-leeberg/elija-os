/** Trim only quiet clip edges, never pauses inside words/sentences. */
export function audibleClipRange(channels: readonly Float32Array[], sampleRate: number) {
  const length = channels[0]?.length ?? 0;
  if (!length || sampleRate <= 0) return { start: 0, end: length };
  const quiet = (index: number) => channels.every((channel) => Math.abs(channel[index] ?? 0) < 0.001);
  const maxTrim = Math.min(Math.floor(sampleRate * 0.35), Math.floor(length / 2));
  const margin = Math.ceil(sampleRate * 0.012);
  let start = 0;
  let end = length;
  while (start < maxTrim && quiet(start)) start += 1;
  while (end > length - maxTrim && quiet(end - 1)) end -= 1;
  return { start: Math.max(0, start - margin), end: Math.min(length, end + margin) };
}