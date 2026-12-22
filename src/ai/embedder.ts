import type { Fact } from '../contracts';
import type { Similarity } from './score.js';
import type { FromWorker, ToWorker } from './embed.worker';

export interface Embedder {
  status(): 'idle' | 'loading' | 'ready' | 'failed';
  load(): void;
  /** Null when the model cannot answer. Waits for a load in progress. */
  similarity(fact: Fact, answer: string): Promise<Similarity | null>;
}

interface Refs { answers: number[][]; withQuestion: number[][]; topic: number[][] }
const dot = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };
const best = (refs: number[][], v: number[]) => refs.reduce((m, r) => Math.max(m, dot(r, v)), 0);

/** Turns any "texts in, unit vectors out" function into similarities. Reference vectors are computed once. */
export function createSimilarity(facts: Fact[], embed: (texts: string[]) => Promise<number[][]>) {
  let refs: Promise<Map<string, Refs>> | null = null;
  const build = async () => {
    const texts = facts.flatMap((f) => [...f.answers, ...f.answers.map((a) => `${f.question} ${a}`), f.question, f.line]);
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += 32) vectors.push(...await embed(texts.slice(i, i + 32)));
    const map = new Map<string, Refs>();
    let at = 0;
    for (const f of facts) {
      const n = f.answers.length;
      map.set(f.id, { answers: vectors.slice(at, at + n), withQuestion: vectors.slice(at + n, at + 2 * n), topic: vectors.slice(at + 2 * n, at + 2 * n + 2) });
      at += 2 * n + 2;
    }
    return map;
  };
  const prepare = () => (refs ??= build().catch((e) => { refs = null; throw e; }));
  return {
    prepare,
    async similarity(fact: Fact, answer: string): Promise<Similarity | null> {
      const all = await prepare(), mine = all.get(fact.id);
      if (!mine) return null;
      const text = answer.slice(0, 300);
      const [a, q] = await embed([text, `${fact.question} ${text}`]) as [number[], number[]];
      let distractor = 0;
      for (const [id, r] of all) if (id !== fact.id) distractor = Math.max(distractor, best(r.answers, a));
      return { answer: best(mine.answers, a), withQuestion: best(mine.withQuestion, q), distractor, topic: best(mine.topic, a) };
    },
  };
}

export function createWorkerEmbedder(facts: Fact[]): Embedder {
  let state: ReturnType<Embedder['status']> = 'idle';
  let worker: Worker | null = null;
  let ready: Promise<boolean> | null = null;
  let next = 0;
  const waiting = new Map<number, { ok(v: number[][]): void; no(e: Error): void }>();
  const send = (m: ToWorker) => worker!.postMessage(m);
  const embed = (texts: string[]) => new Promise<number[][]>((ok, no) => { const id = next++; waiting.set(id, { ok, no }); send({ type: 'embed', id, texts }); });
  const model = createSimilarity(facts, embed);

  const load = () => {
    if (ready) return;
    state = 'loading';
    ready = new Promise<boolean>((done) => {
      const fail = () => {
        if (state === 'failed') return;
        state = 'failed'; worker?.terminate(); worker = null;
        waiting.forEach((w) => w.no(new Error('model unavailable'))); waiting.clear();
        done(false);
      };
      try {
        worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' });
        worker.onerror = fail;
        worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
          if (data.type === 'failed') return fail();
          if (data.type === 'ready') { model.prepare().then(() => { state = 'ready'; done(true); }, fail); return; }
          const w = waiting.get(data.id); waiting.delete(data.id);
          if (data.type === 'vectors') w?.ok(data.vectors); else w?.no(new Error('embedding failed'));
        };
        send({ type: 'load' });
      } catch { fail(); }
    });
  };
  return {
    status: () => state,
    load,
    async similarity(fact, answer) { load(); return (await ready) ? model.similarity(fact, answer) : null; },
  };
}
