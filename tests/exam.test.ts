import { describe, expect, it } from 'vitest';
import { allFacts } from '../src/content/lectures';
import { buildExam, gradeExam, pickEnding } from '../src/core/exam';
import type { ExamAnswer } from '../src/contracts';

const notes = (h: (i: number) => number) => allFacts().map((f, i) => ({ factId: f.fact.id, text: f.fact.note, heard: h(i), done: true }));

describe('friday exam', () => {
  it('asks about what you slept through', () => {
    const missed = new Set([2, 9, 17]);
    const items = buildExam(notes((i) => (missed.has(i) ? 0.05 : 1)), 42);
    expect(items).toHaveLength(5);
    expect(new Set(items.map((i) => i.fact.id)).size).toBe(5);
    expect(items.filter((i) => i.heard < 0.2)).toHaveLength(3);
  });
  it('after a skip, only asks about lectures you sat through', () => {
    const mon = notes(() => 0.9).slice(0, 6);
    expect(buildExam(mon, 3).every((i) => i.lecture === 'physics')).toBe(true);
  });
  it('treats lectures you never attended as missed', () => expect(buildExam([], 1).every((i) => i.heard === 0)).toBe(true));
  it('gives no assignment marks for a blank paper and caps at 100', () => {
    const a = (score: number) => buildExam([], 1).map((item): ExamAnswer => ({ item, answer: '', judgement: { score, verdict: 'caught', reply: '', source: 'rules' } }));
    expect(gradeExam(a(0), 20)).toBe(0); expect(gradeExam(a(1), 20)).toBe(100); expect(gradeExam(a(0.5), 3)).toBe(56);
  });
  it('reaches every ending', () => {
    const base = { examPct: 50, sleepBlocks: 5, thrownOut: 0, bluffsWon: 0 };
    expect(pickEnding(base).id).toBe('scraped');
    expect(pickEnding({ ...base, examPct: 85 }).id).toBe('topper');
    expect(pickEnding({ ...base, bluffsWon: 4 }).id).toBe('larper');
    expect(pickEnding({ ...base, sleepBlocks: 18, examPct: 90 }).id).toBe('rested');
    expect(pickEnding({ ...base, sleepBlocks: 18, examPct: 45 }).id).toBe('rested');
    expect(pickEnding({ ...base, thrownOut: 3, examPct: 100 }).id).toBe('dean');
    expect(pickEnding({ ...base, examPct: 10 }).id).toBe('dean');
  });
});
