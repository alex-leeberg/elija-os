let audioContext: AudioContext | null = null;
let velcroBuffer: AudioBuffer | null = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  audioContext ??= new AudioContextClass();
  return audioContext;
}

export async function primeElijaAudio() {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === "suspended") await context.resume();
  velcroBuffer ??= createVelcroBuffer(context);
}

export function playVelcroDrag() {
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

export function playSuccessPing() {
  playToneSequence([
    { frequency: 392, start: 0, duration: 0.12, gain: 0.055 },
    { frequency: 523.25, start: 0.1, duration: 0.18, gain: 0.05 },
  ]);
}

export function playTimerUnlockChime() {
  playToneSequence([
    { frequency: 329.63, start: 0, duration: 0.28, gain: 0.04 },
    { frequency: 440, start: 0.04, duration: 0.32, gain: 0.035 },
  ]);
}

function createVelcroBuffer(context: AudioContext) {
  const duration = 0.18;
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    const envelope = 1 - i / data.length;
    data[i] = (Math.random() * 2 - 1) * envelope * 0.6;
  }
  return buffer;
}

function playToneSequence(
  tones: Array<{ frequency: number; start: number; duration: number; gain: number }>,
) {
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