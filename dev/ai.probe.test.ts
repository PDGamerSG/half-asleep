import { test } from 'vitest';
import { pipeline, env } from '@huggingface/transformers';
import { DATASET } from './ai.dataset';
import { allFacts } from '../src/content/lectures';
import { judgeRules } from '../src/ai/rules';
import { embeddingScore, evidence, guard } from '../src/ai/score';
declare const process: { env: Record<string, string | undefined> };
test.skipIf(!process.env.AI_CALIBRATE)('probe', { timeout: 100000 }, async () => {
  env.cacheDir = process.env.AI_CALIBRATE + '/hf';
  const facts = allFacts().map((f) => f.fact);
  const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
  const ex = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: (process.env.DT ?? 'q8') as 'q8' });
  const emb = async (t: string[]) => (await ex(t, { pooling: 'mean', normalize: true })).tolist() as number[][];
  const A: Record<string, number[][]> = {}, Q: Record<string, number[][]> = {}, T: Record<string, number[][]> = {};
  for (const f of facts) { A[f.id] = await emb(f.answers); Q[f.id] = await emb(f.answers.map((a) => f.question + ' ' + a)); T[f.id] = await emb([f.question, f.line]); }
  const rows = [];
  for (const f of facts) for (const k of ['r', 'w', 'n'] as const) for (const t of DATASET[f.id]![k]) {
    const [a, q] = await emb([t, f.question + ' ' + t]) as [number[], number[]];
    const m = (v: number[][], x: number[]) => Math.max(...v.map((y) => dot(y, x)));
    const sa = m(A[f.id]!, a), sq = m(Q[f.id]!, q), d = Math.max(...facts.filter((g) => g !== f).map((g) => m(A[g.id]!, a))), tp = m(T[f.id]!, a);
    const r = judgeRules(f, t);
    const sim = { answer: sa, withQuestion: sq, distractor: d, topic: tp };
    rows.push({ k, id: f.id, t, r, x: evidence(sim, r), score: guard(embeddingScore(sim, r), r) });
  }
  const pct = (k: string, ok: (x: (typeof rows)[number]) => boolean) => { const l = rows.filter((x) => x.k === k); return `${l.filter(ok).length}/${l.length}`; };
  console.log('rules only   right', pct('r', (x) => x.r.score >= .65), 'wrong refused', pct('w', (x) => x.r.score < .65), 'near refused', pct('n', (x) => x.r.score < .65));
  console.log('rules+model  right', pct('r', (x) => x.score >= .65), 'wrong refused', pct('w', (x) => x.score < .65), 'near refused', pct('n', (x) => x.score < .65));
  for (const x of rows) if ((x.k === 'r') !== (x.score >= .65)) console.log('ERR', x.k, x.id, x.r.kind, x.x.toFixed(2), x.score.toFixed(2), x.t);
  for (const k of 'rwn') { const l = rows.filter((x) => x.k === k && x.r.kind !== 'match' && x.r.kind !== 'exact' && x.r.cap > .5).map((x) => x.x).sort((a, b) => a - b); console.log(k, 'open cases', l.length, 'evidence min/median/max', l[0]?.toFixed(2), l[l.length >> 1]?.toFixed(2), l.at(-1)?.toFixed(2)); }
});
