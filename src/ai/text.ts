/** Text normalisation shared by the rules judge and the reply bank. Pure functions, no DOM. */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALES: Record<string, number> = { hundred: 100, thousand: 1e3, lakh: 1e5, million: 1e6, crore: 1e7, billion: 1e9, trillion: 1e12 };
const PARTS: Record<string, number> = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fifth: 5, sixth: 6, sixths: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const TIME: Record<string, number> = { sec: 1, min: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 };

const STOP = new Set(('a an the of in on at to is are was were be been being am it its this that these those there here he she his her him they them their we our you your i me my '
  + 'and or as by for with from into because due cause do does did has have had will would can could should so then than very really just quite actually basically literally obviously '
  + 'about around approximately roughly nearly almost some sort kind like think guess believe sure sir maam madam professor prof maybe perhaps probably definitely please well um uh hmm '
  + 'inside what which who where when why how all also too much many one called known name answer us if while during thing something').split(' '));
const NEG = new Set(['not', 'no', 'never', 'without', 'nothing', 'none', 'cannot', 'neither', 'nor', 'hardly', 'refused', 'refuse']);
const BREAK = new Set(['|', 'but', 'because', 'so', 'just', 'only', 'instead', 'and']);
const IRREGULAR: Record<string, string> = {
  fell: 'fall', fallen: 'fall', made: 'make', took: 'take', slept: 'sleep', burnt: 'burn', kept: 'keep', stars: 'star', forgery: 'forge', forgeries: 'forge', forged: 'forge', forging: 'forge', closed: 'close', loved: 'love', stored: 'store', filed: 'file', files: 'file',
  freed: 'free', quickly: 'quick', slower: 'slow', slowly: 'slow', slowed: 'slow', faster: 'fast', memories: 'memory', taxes: 'tax', supernovae: 'supernova', batoota: 'batuta',
  hrs: 'hour', hr: 'hour', mins: 'min', minute: 'min', minutes: 'min', secs: 'sec', second: 'sec', seconds: 'sec', yrs: 'year',
};

const SYNONYM: Record<string, string> = {
  simultaneously: 'together', simultaneous: 'together', drop: 'decrease', reduce: 'decrease', lighter: 'decrease', smaller: 'decrease', shrink: 'decrease', grow: 'increase', heavier: 'increase', rise: 'increase',
  stop: 'block', prevent: 'block', rid: 'free',
};
const OPPOSITE: Record<string, string> = { fast: 'slow', quick: 'slow', slow: 'fast', open: 'close', increase: 'decrease' };

const stem = (w: string): string => {
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3).replace(/([^ls])\1$/, '$1');
  if (w.length > 4 && w.endsWith('ed') && !w.endsWith('eed')) return w.slice(0, -2).replace(/([^ls])\1$/, '$1');
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$|^k?mps$/.test(w)) return w.slice(0, -1);
  return w;
};

/** Spelling-insensitive key: tughluq / tughlak, battuta / batoota. */
const phon = (w: string) => w.replace(/gh/g, 'g').replace(/ph/g, 'f').replace(/ck|q/g, 'k').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1');

export function distance(a: string, b: string): number {
  let prev: number[] = [], cur = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const before = prev; prev = cur; cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j]!, before[j - 2]! + 1);
    }
  }
  return cur[b.length]!;
}

export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const x = phon(a), y = phon(b), n = Math.min(x.length, y.length);
  if (x === y) return true;
  if (n < 5 || Math.abs(x.length - y.length) > 1) return false;
  return distance(x, y) <= (n >= 8 && x[0] === y[0] ? 2 : 1);
}

export interface Quantity { value: number; unit: string }
export interface Parsed {
  /** Every word after cleaning, in order. */
  words: string[];
  /** Meaningful stems. A leading "!" means the word was negated. */
  tokens: string[];
  quantities: Quantity[];
  /** How many times "or" offers an alternative. */
  ors: number;
}

const clean = (s: string) => s.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u200b-\u200f]/g, '')
  .replace(/[’`]/g, "'").replace(/⁄/g, '/').replace(/n't\b/g, ' not').replace(/\b(cant|dont|doesnt|didnt|isnt|wasnt|wont|arent)\b/g, 'not').replace(/'s\b/g, '')
  .replace(/r\.? ?e\.? ?m\b\.?/g, 'rem')
  .replace(/(\d),(?=\d{3}\b)/g, '$1')
  .replace(/\b(kilomet(?:re|er)s?|km)\b/g, ' km ')
  .replace(/(?<!k)\bm\s*\/?\s*s\s*\^?\s*-?2\b|(?<=\d)\s*m\s*\/?\s*s\s*\^?\s*-?2?\b|\bmet(?:re|er)s?\s*(?:per|\/|a)\s*sec(?:ond)?s?(?:\s*(?:squared|per sec(?:ond)?|every sec(?:ond)?))?/g, ' mps ')
  .replace(/km\s*(?:per|\/)\s*s(?:ec(?:ond)?s?)?\s*\^?\s*(?:2|squared)?/g, ' kmps ')
  .replace(/\bor (so|something|whatever|thereabouts)\b/g, ' ');

/** Read digits, "nine point eight", "twenty five", "one sixth", "5 billion", "7-9". */
function readNumbers(raw: string[]): { words: string[]; nums: (number | null)[] } {
  const words: string[] = [], nums: (number | null)[] = [];
  const push = (w: string, n: number | null = null) => { words.push(w); nums.push(n); };
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i]!, next = raw[i + 1] ?? '';
    const frac = /^(\d+)\/(\d+)$/.exec(w);
    if (frac && +frac[2]! > 0) { push('#', +frac[1]! / +frac[2]!); continue; }
    if (PARTS[w] && w !== 'fourth' && !(raw[i - 1] === 'the' && w !== 'half')) { push('#', 1 / PARTS[w]!); continue; }
    let v: number | null = /^\d*\.?\d+$/.test(w) ? parseFloat(w) : null, used = 0;
    if (v === null && w in TENS) { v = TENS[w]!; if (next in UNITS && UNITS[next]! > 0 && UNITS[next]! < 10) { v += UNITS[next]!; used = 1; } }
    else if (v === null && w in UNITS) v = UNITS[w]!;
    if (v === null) { push(w); continue; }
    const wordy = !/\d/.test(w);
    if (PARTS[raw[i + 1 + used] ?? ''] && Number.isInteger(v) && v < 10 && wordy) { push('#', v / PARTS[raw[i + 1 + used]!]!); i += used + 1; continue; }
    if (raw[i + used + 1] === 'point' && ((raw[i + used + 2] ?? '') in UNITS || /^\d+$/.test(raw[i + used + 2] ?? ''))) {
      let digits = '', j = i + used + 2;
      while (raw[j] !== undefined && ((raw[j]! in UNITS && UNITS[raw[j]!]! < 10) || /^\d+$/.test(raw[j]!))) digits += raw[j]! in UNITS ? UNITS[raw[j]!] : raw[j], j++;
      v = parseFloat(`${v}.${digits}`); used = j - i - 1;
    }
    let scaled = false;
    while (SCALES[raw[i + used + 1] ?? '']) { v *= SCALES[raw[i + used + 1]!]!; used++; scaled = true; }
    // A lone "one" is a pronoun more often than a number ("one eye open", "no one").
    if (w === 'one' && used === 0 && !scaled) push('one'); else push('#', v);
    i += used;
  }
  return { words, nums };
}

export function parse(text: string): Parsed {
  const raw = clean(text).replace(/(\d)\s*(?:-|–|—|\bto\b)\s*(?=\d)/g, '$1 ~ ').replace(/(\d)([a-z])/g, '$1 $2').replace(/[,;:!?]|\.(?!\d)|\s[-–—]\s/g, ' | ')
    .replace(/[^a-z0-9.\/|~]+/g, ' ').replace(/(?<!\d)\/|\/(?!\d)/g, ' ').split(' ').filter((w) => w && w !== '.');
  const { words, nums } = readNumbers(raw);
  const tokens: string[] = [], quantities: Quantity[] = [];
  let neg = 0, ors = 0;
  words.forEach((w, i) => {
    if (nums[i] !== null) {
      const unit = stem(words[i + 1] ?? '');
      quantities.push({ value: nums[i]!, unit: unit in TIME || unit === 'kmps' || unit === 'km' || unit === 'mps' ? unit : '' });
      tokens.push((neg > 0 ? '!' : '') + '#' + +nums[i]!.toPrecision(4));
      return;
    }
    if (w === 'or') ors++;
    if (NEG.has(w)) { neg = 2; return; }
    if (BREAK.has(w)) neg = 0;
    if (w === '|' || w === '~' || STOP.has(w)) return;
    const t = SYNONYM[stem(w)] ?? stem(w);
    tokens.push(neg > 0 ? OPPOSITE[t] ?? '!' + t : t);
    if (neg > 0) neg--;
  });
  if (words.includes('~') && quantities.length >= 2) {
    const [a, b] = [quantities[quantities.length - 2]!, quantities[quantities.length - 1]!];
    if (!a.unit) a.unit = b.unit;
  }
  return { words: words.filter((w) => w !== '|' && w !== '~'), tokens, quantities, ors };
}

/** Compare numbers strictly, converting between time units. 8 min == 500 s (rounded), 8 min != 80 min. */
export function sameQuantity(a: Quantity, b: Quantity): boolean {
  if ((a.unit === 'km' || a.unit === 'kmps') !== (b.unit === 'km' || b.unit === 'kmps') && (a.unit || b.unit)) return false;
  const ta = TIME[a.unit], tb = TIME[b.unit];
  if (ta && tb && ta !== tb) return Math.abs(a.value * ta - b.value * tb) <= 0.08 * b.value * tb;
  return Math.abs(a.value - b.value) <= 1e-6 * Math.max(1, Math.abs(b.value));
}

/** "8 minutes 20 seconds" is one quantity. */
export function mergeTimes(q: Quantity[]): Quantity[] {
  if (q.length < 2 || !q.every((x, i) => TIME[x.unit] && (i === 0 || TIME[x.unit]! < TIME[q[i - 1]!.unit]!))) return q;
  return [{ value: q.reduce((s, x) => s + x.value * TIME[x.unit]!, 0), unit: 'sec' }];
}
