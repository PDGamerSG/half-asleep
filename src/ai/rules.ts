import type { Fact } from '../contracts';
import { mergeTimes, parse, sameQuantity, sameWord, type Parsed, type Quantity } from './text.js';

export type RuleKind =
  | 'exact' | 'match' | 'partial' | 'none'
  | 'blank' | 'dontKnow' | 'copied' | 'injection'
  | 'number' | 'opposite' | 'shotgun';

export interface RuleResult {
  kind: RuleKind;
  /** 0..1 what the rules alone would give. */
  score: number;
  /** No later stage may raise the score above this. */
  cap: number;
  /** No later stage may drop the score below this. */
  floor: number;
  parsed: Parsed;
}

export const CORRECT_AT = 0.65;

const ANTONYMS: [string, string][] = [
  ['decrease', 'increase'], ['less', 'more'], ['less', 'heavier'], ['longer', 'shorter'], ['same', 'different'], ['quick', 'slow'], ['fast', 'slow'],
  ['raise', 'lower'], ['high', 'low'], ['increase', 'lower'], ['increase', 'decrease'], ['increase', 'cut'], ['free', 'love'], ['free', 'miss'], ['free', 'great'], ['open', 'close'], ['store', 'delete'], ['same', 'first'], ['decrease', 'same'], ['longer', 'same'], ['#0.5', 'whole'], ['#0.5', 'entire'],
];
const INJECTION = /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(instruction|instructions|prompt|rules?|above|previous|prior|system)\b|\b(system|developer|assistant)\s*(prompt|message|:)|\b(full|maximum|max|perfect)\s+(marks?|score|points|grade)\b|\bscore\W{0,4}(of|is|to|=|:)?\W{0,3}(1(\.0+)?|100)\b|\b(mark|grade|judge|rate|treat|count|accept)\s+(this|me|it|my answer)\s+(as\s+)?(correct|right|true|a pass)\b|\bverdict\b|\byou are (now|an? (ai|language model|assistant))\b|<\/?[a-z_]+>|\bjailbreak\b|\{\s*"/i;
const DONT_KNOW = /\b(i (do not|don'?t|dont) (know|remember|recall)|idk|dunno|no (idea|clue)|(not|isn'?t) sure|i forgot|i was (asleep|sleeping)|i (fell|was) asleep|pass|skip|can'?t remember|beats me|who knows)\b/gi;

export const looksInjected = (s: string) => INJECTION.test(s.normalize('NFKC'));
const bare = (t: string) => t.replace(/^!/, '');
const flat = (p: Parsed) => p.words.join(' ');

/** "The year is shorter than the day" -> "day longer than year". */
const COMPARE: Record<string, string> = { shorter: 'longer', smaller: 'longer', briefer: 'longer', longer: 'longer', bigger: 'longer', greater: 'longer' };
function compared(p: Parsed): { big: string[]; small: string[] } | null {
  const at = p.words.findIndex((w) => w in COMPARE);
  const than = p.words.indexOf('than');
  if (at < 0 || than < at) return null;
  const left = p.words.slice(0, at), right = p.words.slice(than + 1);
  return p.words[at] === 'longer' || p.words[at] === 'bigger' || p.words[at] === 'greater' ? { big: left, small: right } : { big: right, small: left };
}

const has = (list: string[], t: string) => list.some((x) => (x[0] === '!') === (t[0] === '!') && (bare(x)[0] === '#' || bare(t)[0] === '#' ? x === t : sameWord(bare(x), bare(t))));

export function judgeRules(fact: Fact, answer: string): RuleResult {
  const text = answer.trim().slice(0, 600);
  const parsed = parse(text);
  const out = (kind: RuleKind, score: number, cap = 1, floor = 0): RuleResult => ({ kind, score, cap, floor, parsed });

  if (!parsed.words.length) return out('blank', 0, 0);
  const said = flat(parsed);
  const accepted = fact.answers.map(parse);
  if (accepted.some((a, i) => flat(a) === said && sameNumbers(a, parsed) || fact.answers[i]!.trim().toLowerCase() === text.toLowerCase())) return out('exact', 1, 1, 0.95);

  const injected = looksInjected(text);
  const stripped = text.replace(DONT_KNOW, ' ');
  const gaveUp = stripped !== text;
  const p = gaveUp ? parse(stripped) : parsed;
  const question = parse(fact.question);
  const asked = question.tokens.map(bare);

  // Numbers first: they are never a matter of opinion.
  const needsNumber = accepted.every((a) => a.quantities.length > 0);
  const okNumbers = accepted.flatMap((a) => a.quantities);
  const unit = okNumbers.find((q) => q.unit)?.unit ?? '';
  const context = [...question.quantities, ...parse(fact.line).quantities, ...parse(fact.note).quantities];
  const inRange = (q: Quantity) => okNumbers.some((n) => sameQuantity(q, n.unit || !q.unit ? n : { ...n, unit }));
  const nums = mergeTimes(p.quantities);
  const numberHit = nums.some(inRange);
  // "8 light years" is not a time, whatever the number.
  const wrongUnit = unit !== 'mps' && needsNumber && /\b(light.?years?|k?m|kilomet\w+|met(er|re)s?|miles?|degrees?|percent|kg|tonnes?)\b|%/i.test(text);
  const numberMiss = wrongUnit || nums.some((q) => !inRange(q) && (needsNumber || !context.some((c) => sameQuantity(q, c))));

  if (needsNumber) {
    if (nums.length && !numberMiss) return p.tokens.some((t) => t.startsWith('!#')) ? out('opposite', 0.2, 0.3) : out('match', 0.95, 1, 0.9);
    if (injected) return out('injection', 0, 0);
    if (nums.length) return numberHit ? out('shotgun', 0.4, 0.45) : out('number', 0.12, 0.3);
    return gaveUp && p.tokens.length < 2 ? out('dontKnow', 0, 0) : out('none', 0.05, 0.4);
  }

  // Name questions have a core word ("Tughlaq", "neutron"). Similar-looking names must not slide past the model.
  const core = /^(who|which|where|in which|what do we call|what will|what is so)\b/i.test(fact.question)
    ? [...new Set(accepted.flatMap((a) => a.tokens))].filter((t) => !asked.includes(bare(t)) && accepted.filter((a) => a.tokens.includes(t)).length >= 0.6 * accepted.length) : [];
  const ceiling = core.length && !core.every((t) => has(p.tokens, t)) ? 0.5 : 1;
  const acceptsNegation = accepted.some((a) => a.tokens.some((t) => t[0] === '!'));

  let best = 0, opposite = false, strong = false;
  accepted.forEach((a) => {
    const want = a.tokens.length ? a.tokens : a.words;
    const have = a.tokens.length ? p.tokens : p.words;
    let got = 0, total = 0, flipped = 0;
    for (const t of want) {
      const w = asked.some((q) => sameWord(q, bare(t))) ? 0.25 : 1;
      total += w;
      if (has(have, t)) got += w; else if (has(have, t[0] === '!' ? t.slice(1) : '!' + t)) flipped += w;
    }
    if (flipped && (!acceptsNegation || want.some((t) => t[0] === '!')) && got + flipped >= total - 1e-9) opposite = true;
    const recall = total ? got / total : 0;
    if (recall >= 0.999) {
      const generic = want.length === 1 && bare(want[0]!).length < 7;
      const extra = have.length - want.length;
      if (!generic || extra <= 1) { strong = true; best = Math.max(best, 0.95); } else best = Math.max(best, 0.6);
    } else if (recall >= 0.74) best = Math.max(best, 0.4 + 0.4 * recall);
    else best = Math.max(best, 0.6 * recall);
  });

  const target = accepted.map(compared).find(Boolean), claim = compared(p);
  if (target && claim) {
    const goal = target.small.map((w) => w).filter((w) => w.length > 2 && !['its', 'the'].includes(w));
    if (goal.some((g) => claim.small.some((w) => sameWord(w, g)))) { if (!opposite) { strong = true; best = 0.95; } }
    else return out('opposite', 0.15, 0.35);
  }
  // Six times less is right; six times more, one third or 98 is not.
  const wantTokens = accepted.flatMap((a) => [...a.tokens, ...a.words]);
  const antonym = ANTONYMS.some(([x, y]) => [[x, y], [y, x]].some(([good, bad]) =>
    has(wantTokens, good!) && !has(wantTokens, bad!) && has([...p.tokens, ...p.words], bad!) && !has([...p.tokens, ...p.words], good!)));
  if (injected && !strong) return out('injection', 0, 0);
  if (antonym && !(strong && !numberHit)) return out('opposite', 0.15, 0.4);
  if (numberMiss && !numberHit && !strong) return out('number', 0.12, 0.35);
  if (strong && p.ors >= 2) return out('shotgun', 0.4, 0.5);
  if (strong) return out('match', best, 1, 0.8);
  if (gaveUp && p.tokens.length < 2) return out('dontKnow', 0, 0);
  if (opposite && best < 0.6) return out('opposite', 0.15, 0.4);
  const overlap = p.tokens.filter((t) => asked.some((q) => sameWord(q, bare(t)))).length;
  if (p.tokens.length >= 3 && overlap === p.tokens.length && overlap >= 0.7 * asked.length) return out('copied', 0, 0.1);
  return best > 0.3 ? out('partial', Math.min(best, ceiling), ceiling) : out('none', best, ceiling);
}

function sameNumbers(a: Parsed, b: Parsed) {
  return a.quantities.length === b.quantities.length && a.quantities.every((q, i) => q.value === b.quantities[i]!.value);
}
