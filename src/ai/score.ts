import type { Judgement } from '../contracts';
import { CORRECT_AT, type RuleResult } from './rules.js';

/** Cosine similarities from the on-device sentence model. */
export interface Similarity {
  /** answer vs accepted answers */ answer: number;
  /** question+answer vs question+accepted */ withQuestion: number;
  /** answer vs accepted answers of the other facts */ distractor: number;
  /** answer vs the question and what the professor said */ topic: number;
}

/**
 * Calibrated on dev/ai.dataset.ts with the real model (all-MiniLM-L6-v2): see dev/ai.probe.test.ts.
 * Plainly wrong answers top out at 0.50; paraphrased right answers start at 0.61.
 */
export const EMBED_PASS = 0.62;
export const EMBED_ABSURD = 0.42;
const WIDTH = 0.07;

export const evidence = (s: Similarity, r: RuleResult) => (s.answer + s.withQuestion) / 2 - 0.4 * s.distractor + 0.1 * r.score;
export const embeddingScore = (s: Similarity, r: RuleResult) =>
  1 / (1 + Math.exp(-(evidence(s, r) - EMBED_PASS) / WIDTH - Math.log(CORRECT_AT / (1 - CORRECT_AT))));

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
/** The rules guard: applied to every model score, so no model or prompt can move a settled answer. */
export const guard = (score: number, r: RuleResult) => clamp(score, r.floor, Math.max(r.cap, r.floor));

const HEDGE = /\b(maybe|perhaps|probably|not sure|i think|i guess|might|possibly|um+|uh+|kind of|sort of|or something)\b/gi;
const SWAGGER = /\b(obviously|clearly|of course|technically|famously|as you said|as you know|everyone knows|scientists?|research|studies|according to|because|therefore|actually|precisely|exactly|historically|sir|professor|depend\w*|basically)\b/gi;

/** 0..1: does a wrong answer sound like somebody who was awake? */
export function bluffPower(answer: string, r: RuleResult, sim: Similarity | null): number {
  const words = r.parsed.words.length;
  if (r.cap === 0 || r.kind === 'copied' || words < 3) return 0;
  const topic = sim ? clamp((Math.max(sim.topic, sim.answer) - 0.2) / 0.35) : clamp(r.score * 2.5 + (r.parsed.tokens.length >= 4 ? 0.2 : 0));
  const length = clamp((words - 3) / 7) * (words > 45 ? 0.4 : 1);
  const swagger = clamp((answer.match(SWAGGER)?.length ?? 0) / 2);
  const hedges = clamp((answer.match(HEDGE)?.length ?? 0) / 2);
  // A plain wrong number or a reversed fact is a mistake, not a bluff. It needs real decoration to pass.
  const plain = r.kind === 'number' || r.kind === 'opposite' || r.kind === 'shotgun' ? 0.2 : 0;
  return clamp(0.4 * topic + 0.35 * length + 0.3 * swagger - 0.35 * hedges - plain);
}
export const BLUFF_AT = { class: 0.45, exam: 0.55 };

export function verdictFor(score: number, bluff: number, context: 'class' | 'exam'): Judgement['verdict'] {
  if (score >= CORRECT_AT) return 'correct';
  return bluff >= BLUFF_AT[context] ? 'bluff' : 'caught';
}
