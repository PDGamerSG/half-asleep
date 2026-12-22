import type { LectureId, Sfx } from '../src/contracts';
import { allFacts } from '../src/content/lectures';
import { createAudio } from '../src/audio';
import { Graph } from '../src/audio/graph';
import { mumble } from '../src/audio/mumble';
import { BEDS, renderBed, type BedId } from '../src/audio/music';
import { ROOM_SFX, SFX, SFX_GAIN } from '../src/audio/sfx';

const audio = createAudio();
const $ = (id: string) => document.getElementById(id)!;
const button = (box: string, text: string, fn: () => void) => {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => { audio.unlock(); fn(); };
  $(box).append(b);
};
for (const s of Object.keys(SFX) as Sfx[]) button('sfx', s, () => audio.play(s));
for (const k of ['title', 'night', 'exam', 'none'] as const) button('beds', k, () => audio.ambience(k));
for (const t of ['physics', 'history', 'biology', 'astronomy'] as LectureId[]) {
  button('beds', `classroom ${t}`, () => audio.ambience('classroom', t));
  button('beds', `dream ${t}`, () => audio.ambience('dream', t));
}
for (const { fact } of allFacts()) button('voice', fact.id, () => audio.say(fact.id, fact.line, fact.dur));
for (const id of ['attention', 'caught', 'out', 'good', 'start1', 'start2', 'dream1', 'dream2', 'wake']) button('voice', id, () => audio.say(id, id, 6));
button('voice', 'mumble', () => audio.say('missing', 'Space is silent, because sound needs something to travel through. Lucky space.', 9));
button('voice', 'stop', () => audio.stopVoice());
$('vol').oninput = (e) => audio.setVolume(Number((e.target as HTMLInputElement).value));
$('drowsy').oninput = (e) => audio.setDrowsy(Number((e.target as HTMLInputElement).value));
const frame = () => { $('mouth').style.width = `${audio.voiceLevel() * 400}px`; requestAnimationFrame(frame); };
frame();

/* ---------- Measuring: nobody has to trust their ears ---------- */
const db = (v: number) => Math.round(200 * Math.log10(Math.max(v, 1e-6))) / 10;

/** Peak, RMS over the audible part, loudest 100 ms, audible length, largest sample jump, spectral centroid. */
function stats(b: AudioBuffer) {
  const w = Math.round(b.sampleRate * 0.05), chans = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  const frames: number[] = [];
  let peak = 0, jump = 0, cross = 0;
  for (let i = 0; i + w <= b.length; i += w) {
    let s = 0;
    for (const d of chans) for (let k = i; k < i + w; k++) {
      s += d[k]! ** 2; peak = Math.max(peak, Math.abs(d[k]!));
      if (k) { jump = Math.max(jump, Math.abs(d[k]! - d[k - 1]!)); if (d[k]! * d[k - 1]! < 0) cross++; }
    }
    frames.push(s / (w * chans.length));
  }
  const loud = frames.filter((f) => f > 1e-7);
  const max = Math.max(...frames);
  return {
    peak: db(peak), rms: db(Math.sqrt(loud.reduce((a, x) => a + x, 0) / (loud.length || 1))), loudest: db(Math.sqrt(max)),
    secs: Math.round((frames.findLastIndex((f) => f > 1e-6) + 1) * 5) / 100, jump: Math.round(jump * 1000) / 1000,
    zcr: Math.round((cross / 2 / chans.length / b.duration)), quietest: db(Math.sqrt(Math.min(...frames))),
  };
}
async function offline(seconds: number, build: (c: OfflineAudioContext) => void) {
  const c = new OfflineAudioContext(2, seconds * 44100, 44100);
  build(c);
  return c.startRendering();
}
/** Jump across the loop point compared with typical jumps nearby. Around 1 means seamless. */
function seam(b: AudioBuffer) {
  const d = b.getChannelData(0), n = b.length;
  let near = 0;
  for (let i = 1; i < 400; i++) near = Math.max(near, Math.abs(d[i]! - d[i - 1]!), Math.abs(d[n - i]! - d[n - i - 1]!));
  const rms = (a: number) => { let s = 0; for (let i = a; i < a + 6400; i++) s += d[i]! ** 2; return Math.sqrt(s / 6400); };
  return { step: Math.round((Math.abs(d[0]! - d[n - 1]!) / (near || 1)) * 100) / 100, before: db(rms(n - 6400)), after: db(rms(0)) };
}

async function measure(quick = false) {
  const rows: Record<string, unknown> = {};
  for (const s of Object.keys(SFX) as Sfx[]) {
    const raw = await offline(3, (c) => { const g = c.createGain(); g.gain.value = SFX_GAIN[s]; g.connect(c.destination); SFX[s](c, g, 0.01); });
    const mix = await offline(3, (c) => { const g = new Graph(c), t = c.createGain(); t.gain.value = SFX_GAIN[s]; t.connect(ROOM_SFX.has(s) ? g.room : g.sfx); g.setVolume(1); SFX[s](c, t, 0.05); });
    if (quick) { rows[s] = [stats(raw).peak, stats(raw).loudest, '->', stats(mix).peak, stats(mix).loudest]; continue; }
    rows[`sfx ${s}`] = { ...stats(raw), out: stats(mix).peak, outLoudest: stats(mix).loudest };
  }
  if (quick) return rows;
  const beds = {} as Record<BedId, AudioBuffer>;
  for (const id of Object.keys(BEDS) as BedId[]) {
    const t = performance.now();
    beds[id] = await renderBed(id);
    rows[`bed ${id}`] = { ...stats(beds[id]), ms: Math.round(performance.now() - t), seam: seam(beds[id]) };
  }
  rows.mumble = stats(await offline(10, (c) => void mumble(c, c.destination, 0.05, allFacts()[0]!.fact.line, 9)));
  const mp3 = await (await fetch('/audio/voice/phy1.mp3')).arrayBuffer();
  const line = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(mp3);
  const loop = (c: OfflineAudioContext, b: AudioBuffer, to: AudioNode) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(); return s; };
  for (const d of [0, 0.5, 1]) {
    for (const [name, parts] of [['voice', 'v'], ['room', 'r'], ['dream', 'd'], ['all + slap', 'vrds']] as const) {
      rows[`mix drowsy=${d} ${name}`] = stats(await offline(8, (c) => {
        const g = new Graph(c);
        g.setVolume(1); g.setDrowsy(d, d);
        if (parts.includes('v')) { const s = loop(c, line, g.voice); g.droop.connect(s.detune); }
        if (parts.includes('r')) loop(c, beds.classroom, g.room);
        if (parts.includes('d')) loop(c, beds['dream-physics'], g.dream);
        if (parts.includes('s')) for (const t of [1, 3, 3.1, 3.2]) SFX.slap(c, g.sfx, t);
      }));
    }
  }
  return rows;
}
$('measure').onclick = async () => {
  $('out').textContent = 'Measuring...';
  $('out').textContent = Object.entries(await measure()).map(([k, v]) => `${k.padEnd(28)} ${JSON.stringify(v)}`).join('\n');
};
Object.assign(window, { audio, measure, renderBed, stats });
