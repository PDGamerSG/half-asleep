import type { AudioEngine, LectureId, Sfx } from '../contracts';
import { Graph } from './graph';
import { mumble } from './mumble';
import { BEDS, renderBed, type BedId } from './music';
import { ROOM_SFX, SFX, SFX_GAIN } from './sfx';

type Kind = Parameters<AudioEngine['ambience']>[0];
interface Playing { id: BedId; src: AudioBufferSourceNode; gain: GainNode }

const FADE = 0.45; // time constant in seconds, so about 1.4 s to swap beds
const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export function createAudio(): AudioEngine {
  let ctx: AudioContext | null = null;
  let graph: Graph | null = null;
  let volume = 0.8;
  let drowsy = 0;
  let applied = '';
  let kind: Kind = 'none';
  let theme: LectureId = 'physics';
  let level = 0;
  let voiceToken = 0;
  let voiceNodes: { stop: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  const scope = new Float32Array(1024);
  const beds = new Map<BedId, Promise<AudioBuffer>>();
  const playing = new Map<BedId, Playing>();
  const files = new Map<string, Promise<ArrayBuffer | null>>();
  const voices = new Map<string, Promise<AudioBuffer | null>>();
  let known: Promise<string[] | null> | null = null;

  const url = (file: string) => `${import.meta.env?.BASE_URL ?? '/'}audio/voice/${file}`;

  const manifest = () => (known ??= fetch(url('manifest.json'))
    .then(async (r) => (r.ok ? Object.keys(((await r.json()) as { durations: Record<string, number> }).durations) : null))
    .catch(() => null));

  function file(id: string): Promise<ArrayBuffer | null> {
    let f = files.get(id);
    if (!f) {
      f = fetch(url(`${encodeURIComponent(id)}.mp3`))
        // A dev server answers missing files with index.html, so check what came back.
        .then((r) => (r.ok && !(r.headers.get('content-type') ?? '').includes('html') ? r.arrayBuffer() : null))
        .catch(() => { files.delete(id); return null; });
      files.set(id, f);
    }
    return f;
  }

  function voice(id: string, c: AudioContext): Promise<AudioBuffer | null> {
    let v = voices.get(id);
    if (!v) {
      v = file(id).then((b) => (b ? c.decodeAudioData(b.slice(0)) : null)).catch(() => null);
      voices.set(id, v);
      void v.then((b) => { if (!b) voices.delete(id); });
    }
    return v;
  }

  async function preload(): Promise<void> {
    for (const id of (await manifest()) ?? []) await file(id);
    // Then compose the rest of the soundtrack one loop at a time, so nothing starts late.
    for (const id of Object.keys(BEDS) as BedId[]) await bed(id).catch(() => null);
  }

  function bed(id: BedId): Promise<AudioBuffer> {
    let b = beds.get(id);
    if (!b) {
      b = renderBed(id);
      beds.set(id, b);
      b.catch(() => beds.delete(id));
    }
    return b;
  }

  /** Which loops the current ambience needs, and where they play. */
  function wanted(): BedId[] {
    if (kind === 'none') return [];
    if (kind === 'classroom' || kind === 'dream') return ['classroom', `dream-${theme}`];
    return [kind];
  }

  function syncBeds(): void {
    if (!ctx || !graph) return;
    const c = ctx, g = graph, want = wanted();
    for (const [id, p] of playing) {
      if (want.includes(id)) continue;
      playing.delete(id);
      p.gain.gain.cancelScheduledValues(c.currentTime);
      p.gain.gain.setTargetAtTime(0, c.currentTime, FADE);
      p.src.stop(c.currentTime + FADE * 8);
    }
    for (const id of want) {
      if (playing.has(id)) continue;
      bed(id).then((buffer) => {
        if (playing.has(id) || !wanted().includes(id)) return;
        const src = c.createBufferSource(), gain = c.createGain();
        src.buffer = buffer; src.loop = true;
        gain.gain.setValueAtTime(0, c.currentTime);
        gain.gain.setTargetAtTime(1, c.currentTime, FADE);
        src.connect(gain).connect(id === 'classroom' ? g.room : id.startsWith('dream') ? g.dream : g.music);
        src.start();
        src.onended = () => gain.disconnect();
        playing.set(id, { id, src, gain });
      }).catch(() => { /* No loop is better than no game. */ });
    }
  }

  function syncDrowsy(): void {
    if (!graph) return;
    const asleep = kind === 'dream';
    const room = asleep ? Math.max(drowsy, 0.85) : drowsy;
    const key = `${room.toFixed(2)}${asleep}`;
    if (key === applied) return; // Called every frame; only touch the graph on a real change.
    applied = key;
    graph.setDrowsy(room, asleep ? Math.max(drowsy, 0.9) : drowsy);
  }

  const resume = () => {
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !document.hidden) ctx.resume().catch(() => undefined);
  };

  function unlock(): void {
    if (ctx) { resume(); return; }
    if (typeof AudioContext === 'undefined') return;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      graph = new Graph(ctx);
    } catch {
      ctx = null; graph = null;
      return;
    }
    graph.setVolume(volume);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx?.suspend().catch(() => undefined);
      else resume();
    });
    for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, resume, { passive: true });
    window.addEventListener('focus', resume);
    resume();
    syncDrowsy();
    syncBeds();
    void preload();
  }

  function stopVoice(): void {
    voiceToken++;
    if (!voiceNodes || !ctx) return;
    const { stop, gain } = voiceNodes, t = ctx.currentTime;
    voiceNodes = null;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(0, t, 0.02);
    for (const n of stop) try { n.stop(t + 0.15); } catch { /* already over */ }
  }

  return {
    unlock,
    stopVoice,
    setVolume(v) {
      volume = clamp(v);
      graph?.setVolume(volume);
    },
    play(s: Sfx, gain = 1) {
      // A hidden tab is suspended: drop effects there instead of queueing a burst for later.
      if (!ctx || !graph || document.hidden || !SFX[s]) return;
      const g = ctx.createGain();
      g.gain.value = SFX_GAIN[s] * Math.min(2, Math.max(0, gain));
      g.connect(ROOM_SFX.has(s) ? graph.room : graph.sfx);
      SFX[s](ctx, g, ctx.currentTime + 0.005);
      setTimeout(() => g.disconnect(), 5000);
    },
    ambience(next, nextTheme) {
      kind = next;
      if (nextTheme) theme = nextTheme;
      syncDrowsy();
      syncBeds();
    },
    say(factId, line, dur, live) {
      stopVoice();
      if (!ctx || !graph) return;
      if (live) files.set(factId, fetch(live).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
      const c = ctx, g = graph, token = voiceToken;
      const gain = c.createGain();
      gain.connect(g.voice);
      const speak = (buffer: AudioBuffer | null) => {
        if (token !== voiceToken) { if (voiceNodes?.gain !== gain) gain.disconnect(); return; }
        voiceToken++;
        const t = c.currentTime + 0.02;
        if (!buffer) {
          if (live) { gain.disconnect(); return; } // A reply is also on paper: silence beats mumbling.
          voiceNodes = { stop: mumble(c, gain, t, line, Math.max(0.6, dur)), gain };
          return;
        }
        const src = c.createBufferSource();
        src.buffer = buffer;
        // Never overrun the slot, even after the sleepy droop slows him down.
        src.playbackRate.value = dur > 0 ? Math.min(1.08, Math.max(1, buffer.duration / dur)) : 1;
        g.droop.connect(src.detune);
        src.connect(gain);
        src.start(t);
        src.onended = () => { g.droop.disconnect(src.detune); gain.disconnect(); };
        voiceNodes = { stop: [src], gain };
      };
      const slow = setTimeout(() => speak(null), live ? 7000 : 1200);
      void voice(factId, c).then((b) => { clearTimeout(slow); speak(b); });
      // Have the next line decoded before he gets there.
      const next = factId.replace(/\d+$/, (n) => String(Number(n) + 1));
      if (next !== factId) void manifest().then((ids) => { if (ids?.includes(next)) void voice(next, c); });
    },
    setDrowsy(v) {
      drowsy = clamp(v);
      syncDrowsy();
    },
    voiceLevel() {
      if (!graph || !voiceNodes || ctx?.state !== 'running') return (level = 0);
      graph.analyser.getFloatTimeDomainData(scope);
      let sum = 0;
      for (const x of scope) sum += x * x;
      const now = Math.min(1, Math.max(0, Math.sqrt(sum / scope.length) - 0.01) * 4.2);
      level += (now - level) * (now > level ? 0.6 : 0.3);
      return level < 0.01 ? 0 : level;
    },
  };
}
