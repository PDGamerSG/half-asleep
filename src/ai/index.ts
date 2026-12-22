import type { AI, Judgement } from '../contracts';
import { allFacts } from '../content/lectures';
import { createWorkerEmbedder, type Embedder } from './embedder';
import { createLlm, type LlmClient } from './llm';
import { createReplies } from './replies.js';
import { judgeRules, looksInjected, type RuleResult } from './rules.js';
import { bluffPower, clamp, embeddingScore, EMBED_ABSURD, evidence, guard, verdictFor, type Similarity } from './score.js';

export { createEyeTracker } from './eyes';

type Question = Parameters<AI['judge']>[0];
export interface AIDeps { llm: LlmClient; embedder: Embedder; random: () => number; budgetMs: number }

/** Never waits longer than `ms`, never rejects. */
export const within = <T>(p: Promise<T | null>, ms: number): Promise<T | null> => new Promise((done) => {
  const t = setTimeout(() => done(null), Math.max(0, ms));
  p.then((v) => { clearTimeout(t); done(v); }, () => { clearTimeout(t); done(null); });
});

export function createAI(deps: Partial<AIDeps> = {}): AI {
  const llm = deps.llm ?? createLlm();
  const embedder = deps.embedder ?? createWorkerEmbedder(allFacts().map((f) => f.fact));
  const reply = createReplies(deps.random);
  const budget = deps.budgetMs ?? 7200;

  const local = (q: Question, rules: RuleResult, sim: Similarity | null): Judgement => {
    const score = sim ? guard(embeddingScore(sim, rules), rules) : guard(rules.score, rules);
    const verdict = verdictFor(score, bluffPower(q.answer, rules, sim), q.context);
    const settled = rules.floor > 0 || rules.cap === 0;
    return { score, verdict, reply: reply({ ...q, rules, verdict }), source: sim && !settled ? 'embedding' : 'rules' };
  };

  async function judge(q: Question): Promise<Judgement> {
    const started = Date.now();
    const left = () => budget - (Date.now() - started);
    const answer = q.answer.slice(0, 600);
    q = { ...q, answer, heard: clamp(Number.isFinite(q.heard) ? q.heard : 1), lies: q.lies.filter((l) => l.trim()) };
    const rules = judgeRules(q.fact, answer);
    if (rules.kind === 'blank' || rules.kind === 'injection') return local(q, rules, null);

    // The on-device model runs alongside the LLM: it is the fallback, and a second opinion on generous marks.
    const similar = within(embedder.similarity(q.fact, answer), budget);
    if (!looksInjected(answer)) {
      const said = await within(llm.judge(q), left() - 300);
      if (said) {
        const sim = await within(similar, Math.min(150, left()));
        let score = guard(said.score, rules);
        if (sim && score > 0.6 && rules.score < 0.3 && rules.floor === 0 && evidence(sim, rules) < EMBED_ABSURD) score = 0.3;
        const verdict: Judgement['verdict'] = score >= 0.65 ? 'correct' : rules.cap === 0 ? 'caught' : said.verdict === 'correct' ? verdictFor(score, bluffPower(answer, rules, sim), q.context) : said.verdict;
        // If the guard overruled the model, its reply no longer fits.
        return { score, verdict, reply: verdict === said.verdict ? said.reply : reply({ ...q, rules, verdict }), source: 'llm', ...(verdict === said.verdict && said.voice ? { voice: said.voice } : {}) };
      }
    }
    return local(q, rules, rules.floor > 0 ? null : await within(similar, left()));
  }

  return {
    warmUp() { try { llm.probe(); embedder.load(); } catch { /* rules still work */ } },
    status: () => ({ llm: llm.available(), embedding: embedder.status() }),
    judge: (q) => judge(q).catch(() => local(q, judgeRules(q.fact, q.answer), null)),
  };
}
