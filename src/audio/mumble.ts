import { noise, seeded, throat } from './synth';

export interface Syllable { at: number; dur: number; vowel: string; hiss: boolean; stress: boolean }

/** Turns text into a rhythm: one beat per vowel group, a gap per word, a sulk per full stop. Times are 0..1. */
export function syllables(text: string): Syllable[] {
  const out: Syllable[] = [];
  let t = 0;
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}']+|[.,:;?!]/gu) ?? []) {
    if (/^[.,:;?!]$/.test(word)) { t += word === ',' ? 1.2 : 2.6; continue; }
    const groups = /\d/.test(word) ? [...word].map((d) => 'aeiou'[Number(d) % 5] ?? 'a') : word.match(/[aeiouy]+/g) ?? ['m'];
    groups.forEach((g, i) => {
      const dur = i === 0 && word.length > 3 ? 1.15 : 0.9;
      out.push({ at: t, dur, vowel: g[0] === 'y' ? 'i' : g[0]!, hiss: i === 0 && /^(s|sh|ch|f|th|t|k|c|p)/.test(word), stress: i === 0 && word.length > 3 });
      t += dur;
    });
    t += 0.35;
  }
  const total = out.length ? out[out.length - 1]!.at + out[out.length - 1]!.dur : 1;
  return out.map((s) => ({ ...s, at: s.at / total, dur: s.dur / total }));
}

/** An old man grumbling exactly in the rhythm of the sentence. Returns the nodes to stop early. */
export function mumble(c: BaseAudioContext, out: AudioNode, t: number, text: string, dur: number): AudioScheduledSourceNode[] {
  const beats = syllables(text), r = seeded(text.length * 31);
  const len = Math.min(dur * 0.9, beats.length * 0.26 + 0.5);
  const body = c.createGain();
  body.gain.value = 0.9;
  body.connect(out);
  const th = throat(c, body, t, len + 0.2, 118);
  beats.forEach((b, i) => {
    const at = t + b.at * len, d = b.dur * len, fall = 1 - 0.16 * (i / beats.length);
    th.vowel(b.vowel, at);
    th.vowel('m', at + d * 0.75, 0.02);
    th.osc.frequency.setTargetAtTime(118 * fall * (b.stress ? 1.14 : 0.96) * (0.95 + r() * 0.12), at, 0.03);
    th.amp.gain.setTargetAtTime(b.stress ? 0.95 : 0.7, at + 0.01, 0.014);
    th.amp.gain.setTargetAtTime(0.03, at + d * 0.68, 0.022);
    if (b.hiss) noise(c, body, Math.max(t, at - 0.03), 0.06, { f: 3400, q: 1, peak: 0.12, attack: 0.012 }, r() * 3);
  });
  th.amp.gain.setTargetAtTime(0, t + len, 0.02);
  return [th.osc];
}
