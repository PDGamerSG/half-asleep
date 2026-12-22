import { describe, expect, it } from 'vitest';
import manifest from '../public/audio/voice/manifest.json';
import { createAudio } from '../src/audio';
import { syllables } from '../src/audio/mumble';
import { SFX } from '../src/audio/sfx';
import { allFacts } from '../src/content/lectures';

const EXTRAS = ['attention', 'caught', 'out', 'good', 'start1', 'start2', 'dream1', 'dream2', 'wake'];

describe('audio engine without a browser audio context', () => {
  it('ignores every call before unlock, and unlock itself is safe to repeat', () => {
    const a = createAudio();
    expect(() => {
      a.setVolume(0.5); a.setDrowsy(Number.NaN); a.setDrowsy(2);
      a.ambience('classroom', 'biology'); a.ambience('none');
      a.say('phy1', 'Gravity.', 9); a.stopVoice(); a.stopVoice();
      for (const s of Object.keys(SFX)) a.play(s as keyof typeof SFX);
      a.unlock(); a.unlock();
    }).not.toThrow();
    expect(a.voiceLevel()).toBe(0);
  });
});

describe('mumble rhythm', () => {
  it('keeps syllables ordered inside the line and pauses at full stops', () => {
    const s = syllables('Space is silent. Lucky space.');
    expect(s.length).toBeGreaterThan(6);
    s.forEach((x, i) => { if (i) expect(x.at).toBeGreaterThanOrEqual(s[i - 1]!.at + s[i - 1]!.dur - 1e-9); });
    expect(s.at(-1)!.at + s.at(-1)!.dur).toBeCloseTo(1);
  });
  it('survives empty text and digits', () => {
    expect(syllables('')).toEqual([]);
    expect(syllables('1325').length).toBe(4);
  });
});

describe('recorded voice', () => {
  const files = Object.keys(import.meta.glob('../public/audio/voice/*.mp3', { query: '?url' }));
  const durations: Record<string, number> = manifest.durations;
  it.each([...allFacts().map((f) => [f.fact.id, f.fact.dur - 0.6] as const), ...EXTRAS.map((id) => [id, 6] as const)])('%s exists and fits', (id, max) => {
    expect(files).toContain(`../public/audio/voice/${id}.mp3`);
    expect(durations[id]).toBeGreaterThan(0.5);
    expect(durations[id]).toBeLessThanOrEqual(max);
  });
});
