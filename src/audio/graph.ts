import { impulse } from './synth';

/** Mix levels, tuned against measured loudness in dev/audio.html. */
export const LEVEL = { voice: 1, classroom: 1, dream: 1, music: 1, sfx: 0.8, room: 0.8 };

/**
 * voice ─ analyser ─┐
 * fan, murmur ──────┼─ room ─ low-pass x2 ─┬─ dry ──┐
 * chalk, bell ──────┘                      └─ hall ─┤
 * dream music ─ gain rises with drowsiness ─────────┼─ limiter ─ soft clip ─ volume ─ out
 * title, night, exam ───────────────────────────────┤
 * your own body (slap, gasp...) ────────────────────┘
 */
export class Graph {
  readonly voice: GainNode;
  readonly room: GainNode;
  readonly dream: GainNode;
  readonly music: GainNode;
  readonly sfx: GainNode;
  readonly analyser: AnalyserNode;
  /** Added to the voice's playback detune, in cents: the droop and the seasick wobble. */
  readonly droop: ConstantSourceNode;
  private readonly volume: GainNode;
  private readonly lows: BiquadFilterNode[];
  private readonly dry: GainNode;
  private readonly hall: GainNode;
  private readonly wobble: GainNode;

  constructor(readonly ctx: BaseAudioContext) {
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.volume = gain(0.8);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9; limiter.knee.value = 6; limiter.ratio.value = 20;
    limiter.attack.value = 0.002; limiter.release.value = 0.16;
    // Browsers add make-up gain to compressors; this takes it back out.
    const makeup = gain(0.62);
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) {
      const x = i / 1024 - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
    }
    clip.curve = curve;
    limiter.connect(makeup).connect(clip).connect(this.volume).connect(ctx.destination);

    this.room = gain(1);
    this.lows = [0.6, 0.9].map((q) => {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = q; f.frequency.value = 15000;
      return f;
    });
    this.dry = gain(1);
    this.hall = gain(0.12);
    const verb = ctx.createConvolver();
    verb.buffer = impulse(ctx, 1.9, 0.5);
    this.room.connect(this.lows[0]!).connect(this.lows[1]!);
    this.lows[1]!.connect(this.dry).connect(limiter);
    this.lows[1]!.connect(verb).connect(this.hall).connect(limiter);

    this.voice = gain(LEVEL.voice);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.voice.connect(this.analyser).connect(this.room);

    this.dream = gain(0);
    this.music = gain(LEVEL.music);
    this.sfx = gain(LEVEL.sfx);
    for (const bus of [this.dream, this.music, this.sfx]) bus.connect(limiter);

    this.droop = ctx.createConstantSource();
    this.droop.offset.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.43;
    this.wobble = gain(0);
    lfo.connect(this.wobble);
    for (const f of this.lows) this.wobble.connect(f.detune);
    this.droop.start(); lfo.start();
  }

  setVolume(v: number): void {
    this.ramp(this.volume.gain, Math.min(1, Math.max(0, v)), 0.04);
  }

  /** d: how far the classroom has gone. dreaming: how loud the dream is. Both 0..1. */
  setDrowsy(d: number, dreaming: number, tau = 0.09): void {
    this.ramp(this.lows[0]!.frequency, 15000 * (430 / 15000) ** d ** 0.75, tau);
    this.ramp(this.lows[1]!.frequency, 15000 * (520 / 15000) ** d ** 0.75, tau);
    this.ramp(this.dry.gain, 1 - 0.62 * d, tau);
    this.ramp(this.hall.gain, 0.12 + 0.7 * d, tau);
    this.ramp(this.wobble.gain, 260 * d, tau);
    this.ramp(this.droop.offset, -115 * d * d, tau * 2);
    this.ramp(this.dream.gain, LEVEL.dream * dreaming ** 1.4, tau * 2);
  }

  private ramp(p: AudioParam, v: number, tau: number): void {
    const t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(v, t, tau);
  }
}
