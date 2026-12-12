import { readStorage, writeStorage } from "./local-storage";

const KEY = "lk-deck-sound";

let context: AudioContext | null = null;

/** The card games' sounds are off until the user turns them on, per device. */
export function deckSoundOn(): boolean {
  return readStorage(KEY) === "on";
}

export function setDeckSound(on: boolean): void {
  writeStorage(KEY, on ? "on" : "off");
}

function audio(): AudioContext | null {
  if (!deckSoundOn() || typeof AudioContext === "undefined") return null;
  context ??= new AudioContext();
  return context;
}

// Synthesised from filtered noise: no audio file to ship or to load.
function noise(
  ctx: AudioContext,
  at: number,
  length: number,
  filter: BiquadFilterOptions,
  peak: number,
) {
  const samples = Math.ceil(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const band = new BiquadFilterNode(ctx, filter);
  const gain = new GainNode(ctx, { gain: 0 });
  gain.gain.linearRampToValueAtTime(peak, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(band).connect(gain).connect(ctx.destination);
  source.start(at);
}

/** A rubber stamp hitting the card: a short, dull knock. */
export function playStamp(): void {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  noise(ctx, now, 0.09, { type: "lowpass", frequency: 900 }, 0.5);
  noise(ctx, now, 0.03, { type: "bandpass", frequency: 2400, Q: 2 }, 0.15);
}

/** A small bell: a rare card shows itself, a frame is earned. */
export function playChime(): void {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  [1318.5, 1975.5, 2637].forEach((frequency, i) => {
    const at = now + i * 0.07;
    const tone = new OscillatorNode(ctx, { type: "sine", frequency });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.linearRampToValueAtTime(0.12, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    tone.connect(gain).connect(ctx.destination);
    tone.start(at);
    tone.stop(at + 0.95);
  });
}

/** Cards riffled together: a run of soft flicks. */
export function playShuffle(): void {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;

  for (let i = 0; i < 14; i++) {
    const at = now + i * 0.035 + (i >= 7 ? 0.45 : 0);
    noise(ctx, at, 0.04, { type: "bandpass", frequency: 3200, Q: 1.2 }, 0.08);
  }
}
