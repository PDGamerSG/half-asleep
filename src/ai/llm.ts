import type { AI, Judgement } from '../contracts';

export type LlmVerdict = Pick<Judgement, 'score' | 'verdict' | 'reply' | 'voice'>;
export interface LlmClient {
  probe(): void;
  available(): boolean;
  /** Null when there is no LLM, it failed, or it answered nonsense. */
  judge(q: Parameters<AI['judge']>[0]): Promise<LlmVerdict | null>;
}

const VERDICTS = ['correct', 'bluff', 'caught'];
export function readVerdict(x: unknown): LlmVerdict | null {
  if (typeof x !== 'object' || x === null) return null;
  const { score, verdict, reply, voice } = x as Record<string, unknown>;
  if (typeof score !== 'number' || !Number.isFinite(score) || typeof verdict !== 'string' || !VERDICTS.includes(verdict) || typeof reply !== 'string' || !reply.trim()) return null;
  return { score: Math.min(1, Math.max(0, score)), verdict: verdict as LlmVerdict['verdict'], reply: reply.trim().slice(0, 320), ...(typeof voice === 'string' && /^[\w-]{8,40}$/.test(voice) ? { voice } : {}) };
}

export interface LlmOptions { url?: string; enabled?: boolean; fetch?: typeof fetch; timeoutMs?: number; probeMs?: number }

export function createLlm(o: LlmOptions = {}): LlmClient {
  const url = o.url ?? (import.meta.env.VITE_PROFESSOR_URL || '/api/professor');
  const call: typeof fetch = o.fetch ?? ((...a) => fetch(...a));
  // Plain `vite dev` has no API routes. A dev setup that has them can opt in with VITE_LLM=1.
  const enabled = o.enabled ?? (import.meta.env.PROD || import.meta.env.VITE_LLM === '1');
  let up = false, failures = 0, restUntil = 0;
  let probing: Promise<void> | null = null;

  // The server may be asleep too. Waking it takes up to a minute, so this starts on the title screen.
  const probe = () => (probing ??= (async () => {
    if (!enabled) return;
    try {
      const r = await call(url, { signal: AbortSignal.timeout(o.probeMs ?? 75_000) });
      up = r.ok && (await r.json() as { llm?: unknown }).llm === true;
    } catch { up = false; probing = null; }
  })());

  return {
    probe: () => void probe(),
    available: () => up && Date.now() >= restUntil,
    async judge(q) {
      await Promise.race([probe(), new Promise((r) => setTimeout(r, 600))]); // never make the player wait for a cold start
      if (!up || Date.now() < restUntil) return null;
      try {
        const r = await call(url, {
          method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(o.timeoutMs ?? 5100),
          body: JSON.stringify({ factId: q.fact.id, answer: q.answer.slice(0, 400), heard: q.heard, lies: q.lies.slice(-5).map((l) => l.slice(0, 120)), context: q.context }),
        });
        const v = r.ok ? readVerdict(await r.json()) : null;
        if (!v) throw new Error('bad reply');
        failures = 0;
        return v.voice ? { ...v, voice: `${url}?voice=${v.voice}` } : v;
      } catch {
        // Two failures in a row: stop making the player wait for a minute.
        if (++failures >= 2) { failures = 0; restUntil = Date.now() + 60_000; }
        return null;
      }
    },
  };
}
