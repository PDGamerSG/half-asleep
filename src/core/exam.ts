import type { EndingId, ExamAnswer, ExamItem, NoteEntry } from '../contracts';
import { allFacts } from '../content/lectures';
import { mulberry } from './sim';

/** Friday's paper: mostly the things you slept through, plus two you should know. */
export function buildExam(notes: NoteEntry[], seed: number): ExamItem[] {
  const heard = new Map(notes.map((n) => [n.factId, n.heard]));
  const rng = mulberry(seed ^ 0xe7a3);
  // After a skip to Friday, only ask about lectures you were at least present for.
  const seen = notes.length ? allFacts().filter((f) => heard.has(f.fact.id)) : allFacts();
  const all = seen.map((f) => ({ ...f, heard: heard.get(f.fact.id) ?? 0, r: rng() }));
  const worst = [...all].sort((a, b) => Math.round(a.heard * 5) - Math.round(b.heard * 5) || a.r - b.r).slice(0, 3);
  const rest = all.filter((x) => !worst.includes(x)).sort((a, b) => a.r - b.r).slice(0, 2);
  return [...worst, ...rest].sort((a, b) => a.r - b.r).map(({ fact, lecture, heard: h }) => ({ fact, lecture, heard: h }));
}

export function gradeExam(answers: ExamAnswer[], assignmentBlocks: number): number {
  const raw = answers.reduce((s, a) => s + a.judgement.score, 0) / Math.max(1, answers.length);
  return Math.round(Math.min(100, raw * 100 + (raw > 0 ? assignmentBlocks * 2 : 0)));
}
export function pickEnding(x: { examPct: number; sleepBlocks: number; thrownOut: number; bluffsWon: number }): { id: EndingId; grade: string } {
  const grade = x.examPct >= 90 ? 'A' : x.examPct >= 75 ? 'B' : x.examPct >= 60 ? 'C' : x.examPct >= 40 ? 'D' : 'F';
  if (x.thrownOut >= 3) return { id: 'dean', grade: 'F' };
  if (x.sleepBlocks >= 15 && x.examPct >= 40) return { id: 'rested', grade };
  if (x.examPct >= 80) return { id: 'topper', grade };
  if (x.bluffsWon >= 3) return { id: 'larper', grade };
  return { id: x.examPct >= 40 ? 'scraped' : 'dean', grade };
}
