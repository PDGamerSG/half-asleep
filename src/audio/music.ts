import type { LectureId } from '../contracts';
import { hz, impulse, noise, noiseBuffer, seeded, throat, tone, type Rng } from './synth';

export type BedId = 'title' | 'race' | 'classroom' | 'night' | 'exam' | `dream-${LectureId}`;
type Ctx = BaseAudioContext;

interface Bed {
  /** Loop length and the extra seconds folded back onto the start. */
  length: number;
  tail: number;
  /** Target RMS in dBFS after rendering, so the mix does not depend on synthesis details. */
  level: number;
  build(k: Kit): void;
}

/** `hits` is for notes that ring past the loop end; `cont` cross-fades continuous layers with themselves. */
interface Kit { c: Ctx; L: number; end: number; hits: AudioNode; wet: AudioNode; cont: AudioNode; r: Rng }

const RATE = 32000;

/* ---------- Instruments ---------- */

/** Tired electric piano. `sag` cents: the note droops as the player loses consciousness. */
function rhodes({ c }: Kit, out: AudioNode, t: number, midi: number, dur: number, vel: number, sag = 0) {
  const f = hz(midi);
  const car = c.createOscillator(), mod = c.createOscillator(), idx = c.createGain(), g = c.createGain();
  car.frequency.value = f; mod.frequency.value = f;
  idx.gain.setValueAtTime(f * vel * 2.2, t);
  idx.gain.exponentialRampToValueAtTime(f * 0.05, t + Math.min(1.4, dur));
  mod.connect(idx).connect(car.frequency);
  const end = t + dur + 0.5;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.006);
  g.gain.exponentialRampToValueAtTime(vel * 0.35, t + Math.max(0.05, dur));
  g.gain.exponentialRampToValueAtTime(vel * 0.001, end);
  if (sag) for (const o of [car, mod]) {
    o.detune.setValueAtTime(0, t + dur * 0.25);
    o.detune.linearRampToValueAtTime(-sag, t + dur);
  }
  car.connect(g).connect(out);
  for (const o of [car, mod]) { o.start(t); o.stop(end + 0.02); }
  tone(c, out, t, 0.12, { f: f * 7, peak: vel * 0.07, attack: 0.001 });
}

function musicBox({ c }: Kit, out: AudioNode, t: number, midi: number, vel: number) {
  const f = hz(midi);
  tone(c, out, t, 1.5, { f, peak: vel, attack: 0.002 });
  tone(c, out, t, 0.6, { f: f * 2.76, peak: vel * 0.28, attack: 0.001 });
  tone(c, out, t, 0.2, { f: f * 5.4, peak: vel * 0.12, attack: 0.001 });
}

/** Slow swell with rounded ends. */
function pad({ c }: Kit, out: AudioNode, t: number, midi: number, dur: number, vel: number, wave: OscillatorType = 'sine', spread = 6, pan = 0) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + dur * 0.4);
  g.gain.setValueAtTime(vel, t + dur * 0.55);
  g.gain.linearRampToValueAtTime(0, t + dur);
  const p = c.createStereoPanner();
  p.pan.value = pan;
  g.connect(p).connect(out);
  for (const d of [-spread, spread]) {
    const o = c.createOscillator();
    o.type = wave; o.frequency.value = hz(midi); o.detune.value = d;
    o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
}

function lowpass(c: Ctx, out: AudioNode, f: number, q = 0.7) {
  const n = c.createBiquadFilter();
  n.type = 'lowpass'; n.frequency.value = f; n.Q.value = q;
  n.connect(out);
  return n;
}

/** Steady filtered noise for the whole loop, with an optional swell that repeats exactly `cycles` times. */
function bedNoise(k: Kit, kind: 'white' | 'brown', type: BiquadFilterType, f: number, q: number, gain: number, cycles = 0, depth = 0) {
  const src = k.c.createBufferSource();
  src.buffer = noiseBuffer(k.c, kind); src.loop = true;
  const flt = k.c.createBiquadFilter();
  flt.type = type; flt.frequency.value = f; flt.Q.value = q;
  const g = k.c.createGain();
  g.gain.value = gain;
  src.connect(flt).connect(g).connect(k.cont);
  src.start(0, k.r() * 3); src.stop(k.end);
  if (cycles) lfo(k, g.gain, cycles, gain * depth);
}

/** Drone whose frequency fits the loop a whole number of times, so it continues through the seam in phase. */
function drone(k: Kit, f: number, gain: number, wave: OscillatorType = 'sine', cycles = 0, depth = 0, out: AudioNode = k.cont) {
  const o = k.c.createOscillator(), g = k.c.createGain();
  o.type = wave; o.frequency.value = Math.round(f * k.L) / k.L;
  g.gain.value = gain;
  o.connect(g).connect(out);
  o.start(0); o.stop(k.end);
  if (cycles) lfo(k, g.gain, cycles, gain * depth);
}

function lfo(k: Kit, target: AudioParam, cycles: number, amount: number) {
  const o = k.c.createOscillator(), g = k.c.createGain();
  o.frequency.value = cycles / k.L; g.gain.value = amount;
  o.connect(g).connect(target);
  o.start(0); o.stop(k.end);
}

/* ---------- Beds ---------- */

const BEAT = 60 / 68;
/** Lazy swing: the off-beat arrives late, like you. */
const swing = (beat: number) => (Math.floor(beat) + (beat % 1 >= 0.5 ? 0.66 + (beat % 1 - 0.5) * 0.68 : (beat % 1) * 1.32)) * BEAT;

const title: Bed = {
  length: 32 * BEAT, tail: 3, level: -21,
  build(k) {
    const warm = lowpass(k.c, k.hits, 3200);
    const send = k.c.createGain();
    send.gain.value = 0.35;
    warm.connect(send).connect(k.wet);
    // F, D minor, G minor, C, F, A7 to D minor, B flat minor (the sigh), C.
    const chords = [[53, 57, 60, 64], [50, 57, 60, 65], [55, 58, 62, 65], [48, 58, 62, 64], [53, 57, 60, 64], [45, 55, 61, 65], [46, 56, 61, 65], [48, 58, 62, 64]];
    chords.forEach((ch, bar) => {
      const b = bar * 4;
      tone(k.c, warm, swing(b), 1.5, { f: hz(ch[0]! - 12), peak: 0.3, attack: 0.012, hold: 0.45 });
      tone(k.c, warm, swing(b + 2.5), 0.9, { f: hz(ch[0]! - 5), peak: 0.18, attack: 0.012, hold: 0.3 });
      ch.slice(1).forEach((m, i) => {
        rhodes(k, warm, swing(b + 1) + i * 0.018, m, 0.75, 0.085);
        rhodes(k, warm, swing(b + 2.5) + i * 0.024, m, 1.1, 0.07);
      });
      for (const s of [1, 3]) noise(k.c, k.hits, swing(b + s), 0.16, { type: 'highpass', f: 5200, peak: 0.018, attack: 0.02 }, k.r() * 3);
      noise(k.c, k.hits, swing(b + 3.5), 0.05, { type: 'highpass', f: 7000, peak: 0.013, attack: 0.004 }, k.r() * 3);
    });
    // [beat, note, beats, velocity, sag, lateness]
    const tune: [number, number, number, number, number?, number?][] = [
      // The hook, more or less awake.
      [0, 72, 1, 0.25], [1, 69, 0.5, 0.2], [1.5, 72, 0.5, 0.21], [2, 77, 1.4, 0.27], [3.5, 76, 0.5, 0.19],
      [4, 74, 1, 0.23], [5, 72, 0.5, 0.18], [5.5, 69, 2, 0.2],
      // Again, but it is losing the thread. Each note later, softer, flatter.
      [8, 70, 1, 0.21], [9, 67, 0.5, 0.16, 30, 0.05], [9.5, 70, 0.5, 0.15, 50, 0.1], [10, 74, 1.6, 0.17, 110, 0.18],
      [12, 72, 2.6, 0.13, 420, 0.32],
      // Nothing. Then awake! Definitely awake. Was never asleep.
      [15.5, 84, 0.22, 0.3], [15.75, 81, 0.2, 0.26], [16, 84, 0.4, 0.31],
      [17, 69, 0.5, 0.2], [17.5, 72, 0.5, 0.22], [18, 77, 1.4, 0.27], [19.5, 79, 0.5, 0.2],
      [20, 76, 1, 0.23], [21, 73, 0.5, 0.18], [21.5, 69, 1.6, 0.2],
      [24, 73, 1, 0.21], [25, 70, 0.6, 0.16, 40, 0.08], [26, 68, 1.4, 0.15, 130, 0.2],
      [28, 67, 2.2, 0.12, 500, 0.35],
      // A small hiccup that throws it back to the top.
      [31.5, 79, 0.2, 0.3], [31.75, 76, 0.2, 0.24],
    ];
    for (const [b, m, len, v, sag = 0, late = 0] of tune) {
      rhodes(k, warm, swing(b) + late, m, len * BEAT, v, sag);
      if (v >= 0.2) musicBox(k, k.wet, swing(b) + late + 0.012, m + 12, v * 0.16);
    }
  },
};

const classroom: Bed = {
  length: 28, tail: 2.5, level: -34,
  build(k) {
    const { c, r, L } = k;
    // Ceiling fan: air, three blades, mains hum, and the one screw nobody has tightened.
    bedNoise(k, 'brown', 'lowpass', 420, 0.6, 0.5, Math.round(3.6 * L), 0.34);
    bedNoise(k, 'white', 'bandpass', 800, 0.5, 0.05, Math.round(3.6 * L), 0.5);
    drone(k, 100, 0.016); drone(k, 200, 0.007);
    const turn = L / Math.round(1.2 * L);
    for (let t = 0.3; t < L; t += turn) tone(c, k.hits, t, 0.03, { f: 1720, f1: 1300, peak: 0.011, attack: 0.001, pan: 0.15 });
    // Traffic a long way below, with horns.
    bedNoise(k, 'brown', 'lowpass', 150, 0.5, 0.35, 2, 0.6);
    const far = lowpass(c, k.wet, 1100);
    [[5.2, 0.16], [5.45, 0.32], [19.1, 0.5]].forEach(([t, d]) => [392, 494].forEach((f) => tone(c, far, t!, d!, { wave: 'sawtooth', f, peak: 0.03, attack: 0.02, hold: d! * 0.7, pan: -0.7 })));
    // Murmur: people who are also not listening.
    const back = lowpass(c, k.wet, 850);
    for (let v = 0; v < 5; v++) {
      const p = c.createStereoPanner();
      p.pan.value = -0.8 + v * 0.4;
      p.connect(back);
      for (let t = 0.8 + r() * 4; t < L - 2; t += 3 + r() * 5) {
        const n = 4 + Math.floor(r() * 7), f0 = 105 + v * 24, th = throat(c, p, t, n * 0.19 + 0.2, f0);
        for (let i = 0; i < n; i++) {
          const at = t + i * 0.19 + r() * 0.05;
          th.vowel('aeiou'[Math.floor(r() * 5)]!, at);
          th.osc.frequency.setTargetAtTime(f0 * (0.9 + r() * 0.3), at, 0.04);
          th.amp.gain.setTargetAtTime(0.12 + r() * 0.08, at, 0.02);
          th.amp.gain.setTargetAtTime(0.004, at + 0.1, 0.025);
        }
        th.amp.gain.setTargetAtTime(0, t + n * 0.19, 0.03);
      }
    }
    // A koel climbing its scale outside the left window, and sparrows.
    [9, 10.1, 11.15, 12.2].forEach((t, i) => {
      tone(c, k.wet, t, 0.16, { f: 760 + i * 60, f1: 860 + i * 60, peak: 0.03, attack: 0.05, pan: -0.8 });
      tone(c, k.wet, t + 0.2, 0.42, { f: 1040 + i * 75, f1: 1420 + i * 95, glide: 0.2, peak: 0.045, attack: 0.06, hold: 0.15, pan: -0.8 });
    });
    for (const s of [2.1, 15.8, 23.4]) for (let i = 0; i < 6; i++) {
      const f = 3300 + r() * 1300;
      tone(c, k.wet, s + i * 0.17 + r() * 0.06, 0.07, { f, f1: f * (0.75 + r() * 0.5), peak: 0.022, attack: 0.01, pan: -0.6 });
    }
  },
};

const night: Bed = {
  length: 24, tail: 2, level: -31,
  build(k) {
    const { c, r, L } = k;
    bedNoise(k, 'brown', 'lowpass', 260, 0.5, 0.16, 3, 0.4);
    // Two crickets who disagree about the tempo.
    [[4350, 0.75, 0.05, -0.55], [3920, 0.96, 0.032, 0.6]].forEach(([f, every, p, pan]) => {
      for (let t = 0.05; t < L - 0.2; t += every!) for (let i = 0; i < 3; i++) tone(c, k.hits, t + i * 0.055, 0.045, { f: f!, peak: p!, attack: 0.012, hold: 0.012, pan });
    });
    for (let i = 0; i < 5; i++) { // A dog, several streets away.
      const t = 13.2 + i * 0.42 + r() * 0.12;
      tone(c, lowpass(c, k.wet, 900), t, 0.12, { wave: 'sawtooth', f: 330, f1: 210, peak: 0.07, attack: 0.01, pan: 0.4 });
    }
    // The phone, face down on the desk. Then again, because of course.
    for (const s of [6, 6.62, 18.5, 19.12]) {
      const desk = lowpass(c, k.hits, 900);
      tone(c, desk, s, 0.42, { wave: 'square', f: 158, peak: 0.075, attack: 0.015, hold: 0.36, pan: 0.3 });
      tone(c, desk, s, 0.42, { wave: 'sawtooth', f: 316, peak: 0.03, attack: 0.015, hold: 0.36, pan: 0.3 });
    }
    // One warm, drowsy chord under it all.
    [[0, 41], [0.5, 48], [1, 57], [12, 38], [12.5, 45], [13, 53]].forEach(([t, m]) => pad(k, k.wet, t!, m!, 12, 0.05));
  },
};

const exam: Bed = {
  length: 16, tail: 2.5, level: -27,
  build(k) {
    const { c, L } = k;
    for (let i = 0; i < L; i++) {
      const tock = i % 2 === 1;
      noise(c, k.hits, i, 0.02, { f: tock ? 2100 : 2900, q: 4, peak: 0.8, attack: 0.0008 }, i * 0.2);
      tone(c, k.hits, i, 0.06, { f: tock ? 760 : 1010, peak: 0.13, attack: 0.001 });
      noise(c, k.wet, i, 0.03, { f: tock ? 1700 : 2300, q: 3, peak: 0.5, attack: 0.001 }, i * 0.3);
      // Heart, slightly quicker than you would like.
    }
    for (let t = 0; t < L - 0.01; t += 0.8) {
      tone(c, k.hits, t, 0.16, { f: 62, f1: 42, peak: 0.26, attack: 0.008 });
      tone(c, k.hits, t + 0.21, 0.14, { f: 54, f1: 38, peak: 0.16, attack: 0.008 });
    }
    const dark = lowpass(c, k.cont, 420, 2);
    drone(k, hz(38), 0.09, 'sawtooth', 2, 0.4, dark); drone(k, hz(38) + 0.5, 0.08, 'sawtooth', 0, 0, dark);
    drone(k, hz(45), 0.05, 'triangle', 4, 0.5, dark);
    [[0, 62], [4, 63], [8, 62], [12, 61]].forEach(([t, m]) => pad(k, k.wet, t!, m!, 5, 0.035, 'triangle', 9));
    [3.5, 7.5, 11.5, 14.5, 15.5].forEach((t, i) => { // Plucks that never resolve.
      const m = [74, 75, 73, 74, 80][i]!;
      tone(c, k.wet, t, 0.5, { wave: 'triangle', f: hz(m), peak: 0.09, attack: 0.003 });
    });
  },
};

const RB = 60 / 156;
/** The title tune, late for class: chair wheels, a tumbling drum, and brass that cannot keep up. */
const race: Bed = {
  length: 32 * RB, tail: 1.5, level: -20,
  build(k) {
    const { c } = k, at = (b: number) => b * RB, warm = lowpass(c, k.hits, 4200), low = lowpass(c, k.hits, 900);
    bedNoise(k, 'brown', 'bandpass', 190, 0.8, 0.12, 16, 0.4);
    const roots = [41, 41, 38, 38, 43, 43, 36, 40];
    roots.forEach((m, bar) => {
      const b = bar * 4;
      for (let i = 0; i < 8; i++) tone(c, low, at(b + i / 2), 0.16, { wave: 'triangle', f: hz(m + (i % 2 ? 12 : 0) + (i === 7 ? -2 : 0)), peak: i % 2 ? 0.16 : 0.3, attack: 0.004, hold: 0.05 });
      for (const i of [0, 1.5, 2, 3.5]) tone(c, k.hits, at(b + i), 0.2, { f: 120, f1: 46, glide: 0.09, peak: 0.42, attack: 0.002 });
      for (const i of [1, 3]) noise(c, k.hits, at(b + i), 0.12, { type: 'bandpass', f: 1900, q: 0.8, peak: 0.3, attack: 0.001 }, i * 0.4);
      for (let i = 0; i < 8; i++) noise(c, k.hits, at(b + i / 2), 0.035, { type: 'highpass', f: 7600, peak: i % 2 ? 0.1 : 0.05, attack: 0.001 }, i * 0.2);
      for (const i of [0.5, 1.5, 2.5, 3.5]) [12, 16, 19].forEach((n) => rhodes(k, warm, at(b + i), m + 12 + n - (m === 38 || m === 43 || m === 40 ? (n === 16 ? 1 : 0) : 0), 0.12, 0.05));
    });
    const tune: [number, number, number][] = [[0, 72, 1], [1, 69, .5], [1.5, 72, .5], [2, 77, 1.5], [3.5, 76, .5], [4, 74, .5], [4.5, 76, .5], [5, 77, .5], [5.5, 81, 1.5], [8, 74, 1], [9, 70, .5], [9.5, 74, .5], [10, 77, 1.5], [11.5, 74, .5], [12, 69, .5], [12.5, 72, .5], [13, 74, .5], [13.5, 77, 2],
      [16, 79, 1], [17, 74, .5], [17.5, 79, .5], [18, 82, 1.5], [19.5, 81, .5], [20, 79, .5], [20.5, 77, .5], [21, 74, .5], [21.5, 70, 1.5], [24, 72, .5], [24.5, 76, .5], [25, 79, .5], [25.5, 84, 1.5], [28, 80, .5], [28.5, 83, .5], [29, 86, .5], [29.5, 88, 2]];
    for (const [b, m, len] of tune) { rhodes(k, warm, at(b), m, len * RB, 0.24); musicBox(k, k.wet, at(b), m + 12, 0.05); }
  },
};

const physics: Bed = { // Lydian, weightless: every pluck falls upward.
  length: 32, tail: 5, level: -23,
  build(k) {
    const { c, r } = k;
    [[50, 57, 64, 68], [52, 59, 66, 68], [50, 57, 61, 66], [47, 57, 62, 68]].forEach((ch, i) => ch.forEach((m, j) => pad(k, k.wet, i * 8 + j * 0.4, m, 11, 0.05, j ? 'sine' : 'triangle', 7, (j - 1.5) * 0.4)));
    const scale = [62, 64, 66, 68, 69, 73, 74, 76, 78, 81];
    for (let i = 0; i < 36; i++) {
      const t = i * (32 / 36) + r() * 0.2, m = scale[(i * 3 + Math.floor(r() * 3)) % 10]!, f = hz(m);
      const o = tone(c, k.wet, t, 1.8, { wave: 'triangle', f, peak: 0.055, attack: 0.02, pan: Math.sin(i) * 0.8 });
      o.detune.setValueAtTime(0, t + 0.4); o.detune.linearRampToValueAtTime(500 + r() * 700, t + 1.8);
    }
    for (const t of [6, 21]) tone(c, k.wet, t, 4, { f: 880, f1: 110, peak: 0.02, attack: 1.2 }); // Something large, still falling.
  },
};

const history: Bed = { // Tanpura and a slow, pompous procession that has lost its capital.
  length: 32, tail: 5, level: -23,
  build(k) {
    const { c } = k, dark = lowpass(c, k.wet, 950);
    const dry = lowpass(c, k.hits, 1500);
    for (let b = 0; b < 8; b++) [43, 50, 50, 38].forEach((m, i) => {
      const t = b * 4 + i * 0.95;
      for (const h of [1, 2, 3, 4, 5]) tone(c, dry, t + h * 0.03, 3.2, { f: hz(m) * h * (1 + h * 0.0004), peak: 0.07 / h ** 0.7, attack: 0.02 + h * 0.03, pan: i % 2 ? 0.3 : -0.3 });
    });
    // Bhairav-flavoured horns: flat second, flat sixth.
    [[0, 50, 6], [4, 51, 3.4], [7, 54, 5], [12, 55, 4], [15.5, 58, 2.6], [18, 57, 6], [24, 51, 3.6], [27, 50, 6]].forEach(([t, m, d]) => {
      pad(k, dark, t!, m!, d!, 0.075, 'sawtooth', 8); pad(k, dark, t! + 0.1, m! - 12, d!, 0.06, 'sawtooth', 5);
    });
    for (let b = 0; b < 4; b++) [0, 3, 3.5, 6].forEach((d, i) => {
      const t = b * 8 + d;
      tone(c, k.wet, t, 1.1, { f: 88, f1: 52, glide: 0.25, peak: i ? 0.16 : 0.32, attack: 0.004 });
      noise(c, k.wet, t, 0.08, { type: 'lowpass', f: 500, peak: i ? 0.1 : 0.2, attack: 0.002 }, i);
    });
  },
};

const biology: Bed = { // Underwater, minor ninths, a heartbeat, bubbles, and something calling.
  length: 32, tail: 5, level: -23,
  build(k) {
    const { c, r } = k, deep = lowpass(c, k.wet, 620, 1.5);
    [[39, 46, 54, 61, 65], [44, 51, 54, 59, 66], [42, 49, 53, 58, 61], [41, 47, 56, 59, 63]].forEach((ch, i) => ch.forEach((m, j) => pad(k, deep, i * 8 + j * 0.3, m, 11, 0.06, 'triangle', 11, (j - 2) * 0.35)));
    bedNoise(k, 'brown', 'lowpass', 300, 0.8, 0.12, 5, 0.6);
    for (let t = 0; t < 31.9; t += 1.6) {
      tone(c, k.hits, t, 0.3, { f: 58, f1: 40, peak: 0.17, attack: 0.02 });
      tone(c, k.hits, t + 0.32, 0.26, { f: 52, f1: 37, peak: 0.1, attack: 0.02 });
    }
    for (let g = 0; g < 11; g++) {
      const s = g * 2.9 + r(), pan = r() * 1.6 - 0.8;
      for (let i = 0, t = s, n = 3 + r() * 5; i < n; i++, t += 0.07 + r() * 0.12) {
        const f = 320 + r() * 600;
        tone(c, k.wet, t, 0.09, { f, f1: f * 2.1, peak: 0.045, attack: 0.012, pan });
      }
    }
    for (const [t, a, b] of [[5, 66, 73], [14, 70, 61], [23, 61, 68]] as const) {
      const o = tone(c, k.wet, t, 3.6, { f: hz(a), f1: hz(b), glide: 2.2, peak: 0.055, attack: 1.0, hold: 1 });
      const v = c.createOscillator(), d = c.createGain();
      v.frequency.value = 4.6; d.gain.value = 22; v.connect(d).connect(o.detune); v.start(t); v.stop(t + 3.7);
    }
  },
};

const astronomy: Bed = { // Glass harmonica in suspended fifths, and very far apart bells.
  length: 32, tail: 6, level: -25,
  build(k) {
    const { c, r } = k;
    [[52, 59, 66, 76, 83], [48, 55, 66, 74, 83], [57, 64, 71, 78, 81], [50, 57, 64, 73, 80]].forEach((ch, i) => ch.forEach((m, j) => {
      pad(k, k.wet, i * 8 + j * 0.6, m, 11, j > 2 ? 0.028 : 0.05, 'sine', j > 2 ? 4 : 2.5, (j - 2) * 0.4);
      if (j > 2) pad(k, k.wet, i * 8 + 1 + j * 0.6, m + 12, 8, 0.008, 'sine', 5, (2 - j) * 0.5);
    }));
    const stars = [88, 83, 90, 95, 86, 93, 81, 88, 97, 90, 85];
    stars.forEach((m, i) => {
      const t = i * 2.9 + r() * 0.8, pan = r() * 1.8 - 0.9;
      for (let e = 0; e < 3; e++) musicBox(k, k.wet, t + e * 0.42, m, 0.05 / (1 + e * 1.6));
      tone(c, k.wet, t, 2.6, { f: hz(m) * 1.003, peak: 0.02, attack: 0.01, pan });
    });
    drone(k, hz(28), 0.05, 'sine', 3, 0.5); drone(k, hz(28) * 1.5, 0.02, 'sine', 5, 0.6);
    bedNoise(k, 'white', 'bandpass', 7200, 0.6, 0.004, 4, 0.8);
  },
};

export const BEDS: Record<BedId, Bed> = {
  title, classroom, night, exam, race,
  'dream-physics': physics, 'dream-history': history, 'dream-biology': biology, 'dream-astronomy': astronomy,
};

/** Renders one seamless loop: whatever rings past the end is folded back onto the beginning. */
export async function renderBed(id: BedId): Promise<AudioBuffer> {
  const bed = BEDS[id];
  const n = Math.round(bed.length * RATE), extra = Math.round(bed.tail * RATE);
  const L = n / RATE;
  const c = new OfflineAudioContext(2, n + extra, RATE);
  const out = c.createGain();
  out.connect(c.destination);
  const wet = c.createGain(), room = c.createConvolver(), roomLevel = c.createGain(), dry = c.createGain();
  room.buffer = impulse(c, Math.min(3.2, bed.tail), 0.45, 71);
  roomLevel.gain.value = 0.9; dry.gain.value = 0.55;
  wet.connect(dry).connect(out);
  wet.connect(room).connect(roomLevel).connect(out);
  const cont = c.createGain();
  cont.gain.setValueAtTime(0, 0);
  cont.gain.linearRampToValueAtTime(1, bed.tail);
  cont.gain.setValueAtTime(1, L);
  cont.gain.linearRampToValueAtTime(0, L + bed.tail);
  cont.connect(out);
  bed.build({ c, L, end: L + bed.tail, hits: out, wet, cont, r: seeded(id.length * 1009 + id.charCodeAt(id.length - 1)) });
  const raw = await c.startRendering();
  const loop = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE });
  let sum = 0, peak = 0;
  const chans = [0, 1].map((ch) => {
    const src = raw.getChannelData(ch), d = loop.getChannelData(ch);
    d.set(src.subarray(0, n));
    for (let i = 0; i < extra; i++) d[i] = d[i]! + src[n + i]!;
    for (let i = 0; i < n; i++) { sum += d[i]! * d[i]!; peak = Math.max(peak, Math.abs(d[i]!)); }
    return d;
  });
  const g = Math.min(10 ** (bed.level / 20) / Math.sqrt(sum / (2 * n) || 1), 0.7 / (peak || 1));
  for (const d of chans) for (let i = 0; i < n; i++) d[i] = d[i]! * g;
  return loop;
}
