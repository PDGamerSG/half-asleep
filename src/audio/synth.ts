/** Small synthesis toolkit shared by effects and music. Works on live and offline contexts. */

export type Rng = () => number;
export const seeded = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const noiseCache = new WeakMap<BaseAudioContext, Record<string, AudioBuffer>>();

/** Four seconds of noise: white, or brown (deep rumble). */
export function noiseBuffer(ctx: BaseAudioContext, kind: 'white' | 'brown'): AudioBuffer {
  let set = noiseCache.get(ctx);
  if (!set) noiseCache.set(ctx, (set = {}));
  if (set[kind]) return set[kind];
  const n = Math.floor(ctx.sampleRate * 4);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const r = seeded(kind === 'white' ? 11 : 23);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  if (kind === 'brown') {
    // Bend the end onto the start so the loop point is inaudible.
    const x = Math.floor(ctx.sampleRate * 0.2);
    for (let i = 0; i < x; i++) d[n - x + i] = d[n - x + i] * (1 - i / x) + d[0] * (i / x);
  }
  return (set[kind] = buf);
}

/** Decaying stereo noise: a room. */
export function impulse(ctx: BaseAudioContext, seconds: number, damping: number, seed = 5): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    const r = seeded(seed + c * 97);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const p = i / n;
      const k = 1 - damping * (0.35 + 0.65 * p);
      lp += (r() * 2 - 1 - lp) * k;
      d[i] = lp * (1 - p) ** 2 * Math.exp(-4 * p) * Math.min(1, i / 60);
    }
  }
  return buf;
}

export interface Env { peak: number; attack?: number; hold?: number }
export interface ToneOpt extends Env {
  wave?: OscillatorType; f: number; f1?: number; glide?: number; detune?: number; pan?: number;
}
export interface NoiseOpt extends Env {
  kind?: 'white' | 'brown'; type?: BiquadFilterType; f: number; f1?: number; q?: number; pan?: number;
}

/** Everything starts and ends at zero gain, so nothing clicks. */
export function envelope(ctx: BaseAudioContext, t: number, dur: number, { peak, attack = 0.002, hold = 0 }: Env): GainNode {
  const g = ctx.createGain();
  const a = Math.min(attack, dur * 0.8);
  const h = Math.min(hold, Math.max(0, dur - a - 0.005));
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (h > 0) g.gain.setValueAtTime(peak, t + a + h);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-5, peak * 0.001), t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.006);
  return g;
}

function panned(ctx: BaseAudioContext, node: AudioNode, out: AudioNode, pan?: number): void {
  if (!pan) { node.connect(out); return; }
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  node.connect(p).connect(out);
}

export function tone(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, o: ToneOpt): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = o.wave ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.glide ?? dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = envelope(ctx, t, dur, o);
  panned(ctx, osc.connect(g), out, o.pan);
  osc.start(t);
  osc.stop(t + dur + 0.02);
  return osc;
}

export function noise(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, o: NoiseOpt, offset = 0): BiquadFilterNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, o.kind ?? 'white');
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.Q.value = o.q ?? 0.8;
  f.frequency.setValueAtTime(o.f, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
  const g = envelope(ctx, t, dur, o);
  panned(ctx, src.connect(f).connect(g), out, o.pan);
  src.start(t, offset % 4);
  src.stop(t + dur + 0.02);
  return f;
}

/** Tape-style saturation: turns a tall thin peak into something that lands. Output never passes 1. */
export function drive(ctx: BaseAudioContext, out: AudioNode, amount: number): AudioNode {
  const s = ctx.createWaveShaper(), curve = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * 4 * amount) / Math.tanh(4 * amount);
  s.curve = curve;
  const g = ctx.createGain();
  g.gain.value = 0.25;
  g.connect(s).connect(out);
  return g;
}

/** Formant frequencies (Hz) of an older male throat, one row per vowel. */
export const VOWELS: Record<string, [number, number, number]> = {
  a: [690, 1150, 2400], e: [460, 1750, 2450], i: [290, 2050, 2750], o: [440, 820, 2350], u: [310, 780, 2250], m: [240, 900, 2100],
};

/** A buzzing source through three formants. Returns the source gain to shape syllables with. */
export function throat(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, f0: number, wave: OscillatorType = 'sawtooth') {
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(f0, t);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, t);
  osc.connect(amp);
  const formants = [1, 0.5, 0.2].map((level, i) => {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = [5, 8, 9][i]!;
    f.frequency.setValueAtTime(VOWELS.a![i]!, t);
    const g = ctx.createGain();
    g.gain.value = level;
    amp.connect(f).connect(g).connect(out);
    return f;
  });
  osc.start(t);
  osc.stop(t + dur + 0.05);
  return {
    osc, amp,
    vowel(v: string, at: number, glide = 0.03) {
      const row = VOWELS[v] ?? VOWELS.a!;
      formants.forEach((f, i) => f.frequency.setTargetAtTime(row[i]!, at, glide));
    },
  };
}
