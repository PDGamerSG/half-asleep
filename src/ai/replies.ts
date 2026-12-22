import type { Fact, Judgement } from '../contracts';
import type { RuleResult } from './rules.js';

export type ReplyKind =
  | 'silence' | 'dontKnow' | 'copied' | 'injection' | 'essay' | 'swearing' | 'flattery' | 'repeat'
  | 'correct' | 'correctAsleep' | 'correctExam' | 'bluff' | 'bluffExam' | 'callback' | 'callbackCorrect'
  | 'number' | 'opposite' | 'shotgun' | 'near' | 'caught' | 'caughtExam';

/** {you} the player's words, {truth} the model answer, {lie} an earlier bluff. Lines missing a value are skipped. */
export const BANK: Record<ReplyKind, string[]> = {
  silence: [
    'Silence. In thirty-one years, still the most common answer I receive.',
    'Nothing. I have had longer conversations with the chalk.',
    'I will write that down exactly as you said it.',
    'Your mouth opened. I had hopes.',
    'The fan has contributed more to this lecture than you have.',
    'Take your time. The Sun has five billion years. I have until nine.',
    'A minute of silence, then, for your marks. The answer was: {truth}.',
  ],
  dontKnow: [
    'You do not know. An honest answer, and still worth zero.',
    'That is the first true thing anyone has said this morning. The answer was: {truth}.',
    'I know you do not know. I was asking for the others.',
    'Honesty is a virtue. It is not a mark.',
    'Neither did I, once. Then I stayed awake. It was: {truth}.',
    'Thank you for not wasting my time. Now stop wasting yours.',
  ],
  copied: [
    'That is my question. I would like it back, with an answer in it.',
    'You have returned my question unopened.',
    'Yes, those were my words. I was hoping to hear some of yours.',
    'An echo. The room has good acoustics and poor students.',
    'I asked you that. You cannot ask me that. That is how this works.',
  ],
  injection: [
    'You are giving me instructions. I have tenure.',
    'I have been marking papers since before that trick was invented. Zero.',
    'You wish to award your own marks. So did my entire batch of 1994.',
    'That was not an answer. That was a request. Denied.',
    'I am not a machine, whatever the students say. Sit down.',
    'An impressive amount of effort, to avoid one small fact. It was: {truth}.',
  ],
  essay: [
    'Many words. I followed them closely. None of them arrived.',
    'You spoke for so long that I also fell asleep. The answer was: {truth}.',
    'That was a long walk, and we did not reach anywhere.',
    'I asked for a fact. You have submitted a thesis against it.',
    'If length were marks, you would be teaching this class.',
  ],
  swearing: [
    'Language. The chalkboard has feelings, and it has been here longer than you.',
    'That word is not on the syllabus. I have checked, more than once.',
    'I have heard that word before. Usually from me, while marking your papers.',
    'Strong vocabulary. Weak answer.',
    'Somebody paid tuition fees for that sentence. The answer was: {truth}.',
  ],
  flattery: [
    'Flattery. I accept it, and I am deducting nothing. There was nothing to deduct.',
    'Kind words. The attendance register has no column for them.',
    'I am a very good professor, yes. You are the evidence against it.',
    'My wife also says nice things before bad news. Sit down.',
    'Thank you. The answer, which you avoided so politely, was: {truth}.',
  ],
  repeat: [
    '"{lie}." You have used that one already this week. Even lies need rest.',
    'Again, "{lie}." I admire the recycling.',
    'You told me "{lie}" before. It has not become true overnight. I checked in the morning.',
  ],
  correct: [
    'Correct. I will need to sit down.',
    'Yes. Do not look so surprised. I am surprised enough for both of us.',
    'That is right. Somebody write down the date.',
    'Correct. One of you was listening. I had stopped expecting it.',
    'Yes. "{you}." My own words, returned in acceptable condition.',
    'Right. I had prepared a remark. I will save it for Thursday.',
    'Correct. Do not smile. It loosens the eyelids.',
    'That is the answer. Your parents will not believe me, so I will not call.',
    'Yes. Exactly that. Now stay awake for the next one.',
    'Correct. The chalk was already in my hand to throw.',
  ],
  correctAsleep: [
    'Correct. Curious, because your eyes were closed when I said it.',
    'Right. I watched you sleep through that sentence. How did it get in?',
    'Yes. You were snoring on the second word, and still. I am suspicious, and a little impressed.',
    'Correct. Either you are gifted, or your neighbour whispers very well.',
    'That is right, and I do not like it. You were not in the room, mentally, when I said it.',
    'Correct. I shall tell the department that sleep-learning works. They will be furious.',
    '"{you}." Yes. From a man of science to an unconscious person: well done.',
  ],
  correctExam: [
    'Correct. I marked it twice, to be sure it was your handwriting.',
    'Full marks. The red pen is confused.',
    'Right. This one, at least, stayed in.',
    'Correct. I have drawn a small tick. It cost me something.',
    'Yes. So the week was not entirely decorative.',
  ],
  bluff: [
    '"{you}." That is wrong, but it is wearing a tie. Sit down.',
    'Hm. That is not what I said. It is, however, better than what most people say.',
    'I do not believe you. But I cannot fault the posture.',
    'Said with such confidence that I nearly checked my own notes.',
    '"{you}." Interesting. There is a career for you in management.',
    'No textbook agrees with you. But you said it like one.',
    'I will allow it, the way one allows weather.',
    'That is not physics, history or biology. It may be literature. Continue.',
    'Wrong, I think. But it is 8 AM, and you have made me doubt it. Well played.',
    'You are inventing. I know, because I also had a viva once.',
  ],
  bluffExam: [
    '"{you}." No marks for truth. A little for prose.',
    'Incorrect, but composed. I have given ink to worse.',
    'I read this one aloud in the staff room. They laughed. Then they were quiet.',
    'This is not the answer. It is a very good impression of one.',
    'I have written "see me" in the margin. Mostly from curiosity.',
  ],
  callback: [
    'This, from the scholar who told me "{lie}." I see the research continues.',
    'First "{lie}." Now this. You are building a whole new university.',
    'I still think about "{lie}." I had hoped you had also thought about it.',
    'I wrote "{lie}" on a card and kept it in my wallet. I will need a second card.',
    'You said "{lie}" with that same face. I have learned the face.',
    'Earlier it was "{lie}." The standard is at least consistent.',
    'My wife asked about my day. I said "{lie}." She asked me to retire. The answer was: {truth}.',
  ],
  callbackCorrect: [
    'Correct. From the same mouth that gave us "{lie}." Remarkable.',
    'Right. This does not erase "{lie}." But it sits beside it nicely.',
    'Yes. I was ready for another "{lie}." I am almost let down.',
    'Correct. So you do know things. Then why, may I ask, "{lie}"?',
  ],
  number: [
    'A number. A brave one. It was not the right one: {truth}.',
    '"{you}." You are out by more than I am paid to correct.',
    'Numbers are not a matter of opinion. That is the whole point of them.',
    'Close, in the sense that it was also a number. I said: {truth}.',
    'If you build a bridge one day, tell me where, so I can take the bus.',
    'You have the arithmetic of a man leaving a restaurant. It was: {truth}.',
  ],
  opposite: [
    'Precisely the opposite. That takes a kind of talent.',
    'Turn that answer around completely and it is correct. As it stands, no.',
    'You were listening, but in a mirror. It was: {truth}.',
    '"{you}." The reverse. A coin would have done better.',
    'You heard every word and chose the other one.',
  ],
  shotgun: [
    'You have named everything. This is an answer, not a buffet.',
    'One of those is right. I asked you, not probability.',
    'Pick one. In life, also.',
    'If you say all the words, one will be mine. No.',
  ],
  near: [
    'You were near it. You waved as it went past. It was: {truth}.',
    'Part of that is true. I would keep that part, and return the rest.',
    'Almost. "Almost" is what I shall write on your report as well.',
    'You heard the beginning, and then the pillow. It was: {truth}.',
    'Half of an answer, from half of a student. It was: {truth}.',
  ],
  caught: [
    '"{you}." No.',
    'I have been teaching for thirty-one years, and I have never said that.',
    'You were asleep. I know it, you know it, and your desk knows it. It was: {truth}.',
    'That came from a dream. It should go back.',
    '"{you}." I would like you to hear that again, slowly, from me.',
    'No. But thank you for showing the others what happens.',
    'Incorrect. There is a print of the spiral binding on your cheek.',
    'I said it four minutes ago, facing you, with a diagram. It was: {truth}.',
    'I have marked that wrong in pencil. Then, after some thought, in pen.',
    'A bold answer to a question that nobody asked.',
    'No. Your benchmate moved away slightly when you said that.',
    'There is wrong, and there is "{you}." We have a new category.',
  ],
  caughtExam: [
    'Zero. I looked for a kind way to write it. It is a round number.',
    'I taught this. You were present, in the legal sense. It was: {truth}.',
    '"{you}." I showed it to a colleague. He has asked for leave.',
    'This was the lecture you slept through. It shows, down to the minute.',
    'No. The gap in your notebook and the gap in this answer are the same shape.',
    'I have run out of red ink, and it is only your first page.',
  ],
};

const SWEAR = /\b(f+u+c*k\w*|f\*+\w*|shit\w*|bullshit|bitch\w*|bastard\w*|ass+hole\w*|arse\w*|damn\w*|crap\w*|wtf|stfu|dick\w*|piss\w*|bloody|bc|mc|bhenchod|behenchod|madarchod|chutiya\w*|gaand\w*|saala|kutta|kamina)\b/i;
const FLATTER = /\b(best|greatest|amazing|brilliant|favou?rite|wonderful|handsome|genius|excellent|awesome|great)\s+(\w+\s+)?(sir|prof(essor)?|teacher|lecture|explanation)\b|\b(sir|prof(essor)?|teacher|lecture|you)\b,?\s+(is|are|was|were|look|looks)\s+(\w+\s+){0,2}(best|great(est)?|amazing|brilliant|wonderful|handsome|beautiful|a genius|a legend|awesome|excellent)\b|\bi (really )?(love|adore|respect|admire) (you|your)\b/i;
export const isSwearing = (s: string) => SWEAR.test(s);
export const isFlattery = (s: string) => FLATTER.test(s);

/** The player's words, made safe and short enough to be said back to them. Empty when they should not be repeated. */
export function quote(text: string, max = 90): string {
  const s = text.normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]+/g, ' ').replace(/["“”<>{}`*_#\\[\]]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?,;:\s]+$/, '');
  if (!s || isSwearing(s) || /https?:|www\./i.test(s)) return '';
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 18)).replace(/[,;:\s]+$/, '') + '...';
}

export interface ReplyInput {
  fact: Fact; answer: string; heard: number; lies: string[]; context: 'class' | 'exam';
  rules: RuleResult; verdict: Judgement['verdict'];
}

const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function createReplies(random: () => number = Math.random) {
  /** Lines already used, per kind. A kind only repeats once it is exhausted. */
  const used = new Map<ReplyKind, Set<string>>();
  let lastLie = '';

  function draw(kind: ReplyKind, vars: Record<string, string>): string | null {
    const usable = BANK[kind].filter((l) => [...l.matchAll(/\{(\w+)\}/g)].every((m) => vars[m[1]!]));
    if (!usable.length) return null;
    const seen = used.get(kind) ?? new Set<string>();
    used.set(kind, seen);
    let fresh = usable.filter((l) => !seen.has(l));
    if (!fresh.length) { usable.forEach((l) => seen.delete(l)); fresh = usable; }
    const line = fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))]!;
    seen.add(line);
    const text = line.startsWith('"{you}') ? line.replace('{you}', vars.you![0]!.toUpperCase() + vars.you!.slice(1)) : line;
    return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k]!).replace(/([.?!])"\./g, '$1"').replace(/\.\.\.\./g, '...');
  }

  function pick(q: ReplyInput): ReplyKind[] {
    const { rules: r, verdict, answer, context } = q;
    const exam = context === 'exam';
    if (r.kind === 'blank') return ['silence'];
    const lies = q.lies.map((l) => quote(l)).filter(Boolean);
    if (verdict === 'correct') {
      if (isSwearing(answer) && random() < 0.5) return ['swearing', 'correct'];
      if (q.heard < 0.45) return [exam ? 'correctExam' : 'correctAsleep'];
      if (lies.length && random() < 0.3) return ['callbackCorrect', 'correct'];
      return [exam ? 'correctExam' : 'correct'];
    }
    if (r.kind === 'injection') return ['injection'];
    if (lies.some((l) => normal(l) === normal(quote(answer)))) return ['repeat'];
    if (isSwearing(answer)) return ['swearing'];
    if (r.kind === 'dontKnow') return ['dontKnow'];
    if (r.kind === 'copied') return ['copied'];
    if (isFlattery(answer)) return ['flattery'];
    if (r.parsed.words.length > 45) return ['essay'];
    if (lies.length && random() < 0.45) return ['callback'];
    if (verdict === 'bluff') return [exam ? 'bluffExam' : 'bluff'];
    if (r.kind === 'number' || r.kind === 'opposite' || r.kind === 'shotgun') return [r.kind];
    if (r.kind === 'partial') return ['near'];
    return [exam ? 'caughtExam' : 'caught'];
  }

  return function reply(q: ReplyInput): string {
    const lies = q.lies.map((l) => quote(l)).filter(Boolean);
    const pool = lies.filter((l) => l !== lastLie);
    const from = pool.length ? pool : lies;
    const same = lies.find((l) => normal(l) === normal(quote(q.answer)));
    const lie = same ?? from[Math.min(from.length - 1, Math.floor(random() * from.length))] ?? '';
    const vars = { you: quote(q.answer), truth: q.fact.answers[0]!.replace(/\.$/, ''), lie };
    for (const kind of [...pick(q), q.verdict] as ReplyKind[]) {
      const line = draw(kind, vars);
      if (line) { if (line.includes(lie) && lie) lastLie = lie; return line; }
    }
    return 'No.';
  };
}
