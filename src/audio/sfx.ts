import type { Sfx } from '../contracts';
import { drive, hz, noise, seeded, throat, tone } from './synth';

type Ctx = BaseAudioContext;
type Player = (c: Ctx, out: AudioNode, t: number) => void;

/** Sounds that belong to the room, so they go underwater with it. The rest happen to your own body. */
export const ROOM_SFX: ReadonlySet<Sfx> = new Set(['chalk', 'bell', 'laugh', 'pageTurn']);

/** Final trim per effect, set from measured peaks and loudness (see dev/audio.html). */
export const SFX_GAIN: Record<Sfx, number> = {
  slap: 1.15, headBang: 0.95, cramp: 0.8, gasp: 1, chalk: 0.75, bell: 1.2, alarm: 0.9, pageTurn: 0.75, pen: 1, elbow: 0.75, doorOpen: 1.25,
  fakeWake: 0.65, realWake: 0.65, suspicion: 0.5, correct: 0.6, caught: 0.8, click: 0.7, snore: 1.45, laugh: 1,
};

/** Electric-piano ping used by the friendly sounds. */
function ping(c: Ctx, out: AudioNode, t: number, midi: number, peak: number, dur = 0.7, detune = 0) {
  tone(c, out, t, dur, { f: hz(midi), peak, attack: 0.003, detune });
  tone(c, out, t, dur * 0.5, { f: hz(midi) * 2, peak: peak * 0.3, attack: 0.003, detune });
  tone(c, out, t, 0.07, { f: hz(midi) * 5.4, peak: peak * 0.16, attack: 0.001, detune });
}

/** Waking up: a breath in, a rush of air, and the room snapping into place on two bright notes. */
function wake(c: Ctx, out: AudioNode, t: number, wrong: boolean) {
  noise(c, out, t, 0.42, { f: 500, f1: 3600, q: 1.2, peak: 0.55, attack: 0.34 });
  tone(c, out, t, 0.4, { f: 130, f1: 520, peak: 0.16, attack: 0.33 });
  const s = t + 0.4;
  noise(c, out, s, 0.09, { type: 'highpass', f: 2200, peak: 0.4, attack: 0.001 });
  tone(c, out, s, 0.2, { f: 170, f1: 62, peak: 0.6 });
  ping(c, out, s, 72, 0.3, 0.9);
  ping(c, out, s + 0.004, 76, 0.2, 0.9);
  // The real one lands on a clean G. The fake one lands late and a quarter-tone short of it.
  ping(c, out, s + (wrong ? 0.152 : 0.13), 79, 0.32, 1.1, wrong ? -48 : 0);
  if (wrong) tone(c, out, s + 0.35, 1.0, { f: hz(66), f1: hz(65), peak: 0.06, attack: 0.7 });
}

export const SFX: Record<Sfx, Player> = {
  slap(c, out, t) {
    noise(c, out, t, 0.05, { f: 700, f1: 2600, q: 0.9, peak: 0.16, attack: 0.045 });
    const room = out;
    out = drive(c, out, 1.7);
    const s = t + 0.045;
    // Crack, palm, cheek, and fingers landing a hair after the palm.
    noise(c, out, s, 0.05, { type: 'highpass', f: 1500, q: 0.5, peak: 1.0, attack: 0.0006 });
    noise(c, out, s, 0.11, { f: 1050, q: 0.9, peak: 1.5, attack: 0.001 }, 1);
    noise(c, out, s + 0.011, 0.06, { f: 2700, q: 0.8, peak: 0.8, attack: 0.0008 }, 2);
    tone(c, out, s, 0.13, { f: 230, f1: 74, peak: 0.85, attack: 0.001 });
    // Slap-back from the far wall: everyone heard that.
    noise(c, room, s + 0.085, 0.1, { f: 1300, q: 0.7, peak: 0.17, attack: 0.002, pan: -0.5 }, 1.5);
    noise(c, room, s + 0.13, 0.14, { f: 1000, q: 0.7, peak: 0.1, attack: 0.004, pan: 0.5 }, 2.5);
  },
  headBang(c, out, t) {
    const pen = out;
    out = drive(c, out, 1.4);
    tone(c, out, t, 0.42, { f: 118, f1: 46, glide: 0.16, peak: 1.0, attack: 0.002 });
    [[147, 0.5, 0.26], [238, 0.34, 0.2], [391, 0.24, 0.13], [655, 0.13, 0.08]].forEach(([f, p, d]) => tone(c, out, t, d!, { f: f!, f1: f! * 0.97, peak: p!, attack: 0.001 }));
    noise(c, out, t, 0.06, { type: 'lowpass', f: 1300, peak: 0.6, attack: 0.001 });
    // The pen bounces, gives up, and rolls.
    let at = t + 0.17, gap = 0.125, level = 0.22;
    for (let i = 0; i < 9; i++) {
      tone(c, pen, at, 0.035, { wave: 'triangle', f: 2900 + (i % 3) * 420, peak: level, attack: 0.0008, pan: 0.2 + i * 0.05 });
      noise(c, pen, at, 0.018, { f: 5200, q: 2, peak: level * 0.9, attack: 0.0006, pan: 0.2 + i * 0.05 }, i * 0.3);
      at += gap; gap = Math.max(0.028, gap * 0.74); level *= 0.86;
    }
    noise(c, pen, at, 0.3, { f: 1900, q: 3, peak: 0.045, attack: 0.05, pan: 0.6 });
  },
  cramp(c, out, t) {
    // A tendon creaking tighter and tighter, then letting go with a sad twang.
    let at = t;
    for (let i = 0; i < 24; i++) {
      const p = i / 24;
      noise(c, out, at, 0.014, { f: 800 + p * 1500, q: 7, peak: 1.0 + p * 1.2, attack: 0.001 }, i * 0.13);
      at += 0.03 - p * 0.02;
    }
    const tw = tone(c, out, at, 0.42, { wave: 'triangle', f: 340, f1: 150, peak: 0.5 });
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 19; depth.gain.value = 140;
    lfo.connect(depth).connect(tw.detune);
    lfo.start(at); lfo.stop(at + 0.45);
  },
  gasp(c, out, t) {
    noise(c, out, t, 0.3, { f: 750, f1: 1500, q: 3, peak: 1.2, attack: 0.22 });
    noise(c, out, t, 0.3, { f: 2100, f1: 3100, q: 3, peak: 0.8, attack: 0.22 }, 1);
    tone(c, out, t + 0.06, 0.22, { wave: 'triangle', f: 330, f1: 640, peak: 0.12, attack: 0.16 });
  },
  chalk(c, out, t) {
    const r = seeded(3);
    [0, 0.19, 0.33, 0.56].forEach((s, i) => {
      const at = t + s, d = [0.13, 0.09, 0.17, 0.12][i]!;
      noise(c, out, at, 0.02, { f: 1900, q: 1.5, peak: 0.9, attack: 0.0008 }, r() * 3);
      tone(c, out, at, 0.03, { f: 820, f1: 500, peak: 0.2, attack: 0.001 });
      noise(c, out, at + 0.01, d, { f: 3300 + r() * 900, f1: 2600 + r() * 1500, q: 2.2, peak: 0.42, attack: 0.02, hold: d * 0.5 }, r() * 3);
    });
    tone(c, out, t + 0.6, 0.07, { f: 2350, f1: 2620, peak: 0.05, attack: 0.02 });
  },
  bell(c, out, t) {
    // Electric corridor bell: a hammer at 17 Hz on a badly hung steel dome.
    const step = 1 / 17;
    for (let i = 0; i < 24; i++) {
      const at = t + i * step, p = 0.17 * (i % 2 ? 0.86 : 1);
      [1, 1.52, 2.41, 3.77].forEach((m, k) => tone(c, out, at, i === 23 ? 1.1 / (k + 1) : 0.15, { f: 905 * m, peak: p / (k * 0.7 + 1), attack: 0.001 }));
      noise(c, out, at, 0.012, { f: 4200, q: 1, peak: 0.14, attack: 0.0006 }, i * 0.11);
    }
  },
  alarm(c, out, t) {
    for (let bar = 0; bar < 2; bar++) for (let i = 0; i < 4; i++) {
      const at = t + bar * 0.75 + i * 0.12;
      tone(c, out, at, 0.075, { wave: 'square', f: 2093, peak: 0.2, attack: 0.002, hold: 0.055 });
      tone(c, out, at, 0.075, { wave: 'square', f: 1046, peak: 0.12, attack: 0.002, hold: 0.055 });
    }
    for (let bar = 0; bar < 2; bar++) tone(c, out, t + bar * 0.75, 0.45, { wave: 'sawtooth', f: 152, peak: 0.1, attack: 0.02, hold: 0.36 });
  },
  pageTurn(c, out, t) {
    noise(c, out, t, 0.26, { f: 1700, f1: 5200, q: 0.8, peak: 0.42, attack: 0.15 });
    for (let i = 0; i < 6; i++) noise(c, out, t + 0.05 + i * 0.033, 0.025, { f: 3800 + i * 300, q: 1.5, peak: 0.24, attack: 0.002 }, i * 0.4);
    noise(c, out, t + 0.27, 0.09, { f: 950, q: 0.8, peak: 0.5, attack: 0.003 }, 2);
  },
  pen(c, out, t) {
    const r = seeded(9);
    for (let i = 0, at = t; i < 6; i++) {
      const d = 0.045 + r() * 0.05;
      noise(c, out, at, d, { f: 3600 + r() * 2200, f1: 3000 + r() * 2600, q: 2.5, peak: 0.42, attack: 0.012 }, r() * 3);
      at += d + 0.018 + (i === 3 ? 0.07 : 0);
    }
    tone(c, out, t + 0.62, 0.03, { f: 1500, f1: 900, peak: 0.14, attack: 0.001 });
  },
  elbow(c, out, t) {
    [0, 0.14].forEach((d, i) => {
      tone(c, out, t + d, 0.13, { f: 185, f1: 78, peak: 0.6 + i * 0.25, attack: 0.003 });
      noise(c, out, t + d, 0.09, { type: 'lowpass', f: 850, peak: 0.6 + i * 0.2, attack: 0.004 }, i);
    });
    noise(c, out, t + 0.2, 0.16, { f: 2100, q: 0.7, peak: 0.09, attack: 0.05 });
  },
  doorOpen(c, out, t) {
    noise(c, out, t, 0.025, { f: 2400, q: 2, peak: 0.9, attack: 0.0008 });
    tone(c, out, t + 0.06, 0.06, { f: 420, f1: 210, peak: 0.45, attack: 0.001 });
    const r = seeded(17);
    for (let i = 0, at = t + 0.14; i < 26; i++) {
      const p = i / 26;
      noise(c, out, at, 0.022, { f: 620 + Math.sin(p * 5) * 260 + r() * 60, q: 14, peak: 1.5 * Math.sin(Math.PI * Math.min(1, p + 0.12)), attack: 0.002 }, r() * 3);
      at += 0.028 - 0.012 * Math.sin(Math.PI * p);
    }
    // Light behind the door.
    noise(c, out, t + 0.25, 1.1, { f: 900, f1: 5200, q: 0.6, peak: 0.13, attack: 0.55 });
    [67, 74, 79, 83].forEach((m, i) => ping(c, out, t + 0.5 + i * 0.07, m, 0.12, 1.1));
  },
  fakeWake: (c, out, t) => wake(c, out, t, true),
  realWake: (c, out, t) => wake(c, out, t, false),
  suspicion(c, out, t) {
    [[0, 45, 0.3], [0.24, 44, 0.9]].forEach(([d, m, len]) => {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 3;
      lp.frequency.setValueAtTime(1100, t + d!); lp.frequency.exponentialRampToValueAtTime(260, t + d! + len!);
      lp.connect(out);
      [-7, 7].forEach((det) => tone(c, lp, t + d!, len!, { wave: 'sawtooth', f: hz(m!), detune: det, peak: 0.34, attack: 0.012, hold: len! * 0.3 }));
      tone(c, lp, t + d!, len!, { f: hz(m! + 12), peak: 0.3, attack: 0.01 });
    });
    for (let i = 0; i < 9; i++) tone(c, out, t + 0.28 + i * 0.07, 0.065, { wave: 'triangle', f: hz(i % 2 ? 80 : 81), peak: 0.035 + i * 0.007, attack: 0.012 });
  },
  correct(c, out, t) {
    ping(c, out, t, 72, 0.4, 0.5);
    ping(c, out, t + 0.11, 79, 0.45, 0.9);
    ping(c, out, t + 0.115, 76, 0.16, 0.8);
  },
  caught(c, out, t) {
    tone(c, out, t, 0.5, { f: 98, f1: 41, glide: 0.2, peak: 0.8, attack: 0.002 });
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 1.5;
    lp.frequency.setValueAtTime(3600, t); lp.frequency.exponentialRampToValueAtTime(480, t + 1.0);
    lp.connect(out);
    // One rude brass cluster that sinks in its chair.
    [50, 56, 57, 62].forEach((m, i) => tone(c, lp, t, 1.05, { wave: 'sawtooth', f: hz(m), f1: hz(m - 3), detune: i * 5 - 8, peak: 0.2, attack: 0.008, hold: 0.28 }));
    noise(c, out, t, 0.12, { f: 1800, q: 0.6, peak: 0.45, attack: 0.001 });
  },
  click(c, out, t) {
    tone(c, out, t, 0.035, { f: 1250, f1: 640, peak: 0.5, attack: 0.001 });
    noise(c, out, t, 0.012, { f: 3400, q: 1.2, peak: 0.4, attack: 0.0006 });
  },
  snore(c, out, t) {
    // In: a wet, rising rattle. It catches. Out: a tiny, contented whistle.
    const th = throat(c, out, t, 1.05, 62);
    th.osc.frequency.linearRampToValueAtTime(94, t + 0.9);
    th.vowel('o', t, 0.01);
    th.vowel('a', t + 0.35, 0.25);
    const g = th.amp.gain;
    for (let i = 0; i < 24; i++) {
      const at = t + 0.03 + i * 0.037, p = i / 24;
      g.setTargetAtTime(0.35 + p * 1.5, at, 0.004);
      g.setTargetAtTime(0.05 + p * 0.3, at + 0.017, 0.005);
      noise(c, out, at, 0.032, { f: 520 + p * 700, q: 2, peak: 0.12 + p * 0.65, attack: 0.004 }, i * 0.17);
    }
    g.setTargetAtTime(0, t + 0.93, 0.006);
    noise(c, out, t + 0.96, 0.07, { f: 1400, q: 2.5, peak: 1.2, attack: 0.003 });
    tone(c, out, t + 0.96, 0.09, { wave: 'sawtooth', f: 150, f1: 85, peak: 0.25, attack: 0.004 });
    const w = tone(c, out, t + 1.32, 0.72, { f: 1180, f1: 820, peak: 0.12, attack: 0.12, hold: 0.25 });
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 7; depth.gain.value = 45;
    lfo.connect(depth).connect(w.detune);
    lfo.start(t + 1.32); lfo.stop(t + 2.1);
    noise(c, out, t + 1.3, 0.75, { f: 1500, f1: 900, q: 1.5, peak: 0.14, attack: 0.15 });
  },
  laugh(c, out, t) {
    const r = seeded(41);
    for (let v = 0; v < 6; v++) {
      const pan = c.createStereoPanner();
      pan.pan.value = -0.8 + v * 0.32;
      pan.connect(out);
      const start = t + (v === 0 ? 0 : 0.08 + r() * 0.3), n = 4 + Math.floor(r() * 4);
      const f0 = [165, 240, 285, 130, 330, 205][v]!, step = 0.125 + r() * 0.04;
      const th = throat(c, pan, start, n * step + 0.1, f0);
      th.vowel(['a', 'e', 'i', 'a', 'e', 'o'][v]!, start, 0.005);
      for (let i = 0; i < n; i++) {
        const at = start + i * step, p = (0.55 + r() * 0.2) * (1 - (i / n) * 0.65);
        th.osc.frequency.setValueAtTime(f0 * (1.22 - i * 0.045), at);
        th.osc.frequency.linearRampToValueAtTime(f0 * (1 - i * 0.04), at + step * 0.6);
        th.amp.gain.setTargetAtTime(p, at + 0.02, 0.01);
        th.amp.gain.setTargetAtTime(0, at + step * 0.5, 0.014);
        noise(c, pan, at, 0.05, { f: 1600, q: 1, peak: 0.13, attack: 0.015 }, r() * 3);
      }
    }
  },
};
