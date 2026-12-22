/** Shared contracts. Every module codes against this file. Do not change it from a feature branch. */
import type * as THREE from 'three';

export type LectureId = 'physics' | 'history' | 'biology' | 'astronomy';
export type Day = 1 | 2 | 3 | 4 | 5;
export type Twist = 'none' | 'warmFan' | 'frontBench' | 'projector' | 'exam';

/** One thing the professor says. `note` is what lands in the notebook if you heard it. */
export interface Fact {
  id: string;
  line: string;
  note: string;
  question: string;
  /** Model answer first, then other accepted phrasings. */
  answers: string[];
  /** Two tempting mistakes, offered next to the right answer. */
  wrong: [string, string];
  /** Seconds this line takes to say. */
  dur: number;
}

export interface Lecture {
  id: LectureId;
  day: Day;
  dayName: string;
  title: string;
  twist: Twist;
  twistName: string;
  twistHint: string;
  facts: Fact[];
}

export type ProfState = 'writing' | 'lecturing' | 'turning' | 'staring' | 'asking' | 'angry';

/* ---------- 3D ----------
 * Units are metres, +Y up. The chalkboard wall is at z = -6.8 and the player looks toward -Z.
 * Room: x -5..5, z -7..4, ceiling y = 3.4. Tall windows on the LEFT wall (x = -5), door on the right wall.
 * Default seated eye: (0, 1.22, 0). Front-bench eye (Wednesday): (0, 1.22, -3.4).
 * The professor walks x -3.2..3.2 along z = -5.4, feet at y = 0, 1.75 m tall, default facing +Z.
 */
export interface ClassroomFrame {
  day: Day;
  twist: Twist;
  /** Head roll in radians. The engine applies it to the camera; use it only for props. */
  headRoll: number;
  /** 0..1 how sleepy the player is. */
  sleepiness: number;
  profX: number;
  profState: ProfState;
  profSpeaking: number;
  /** Lecture progress 0..1 (drives the wall clock). */
  progress: number;
  /** Is the benchmate asleep right now? */
  mateAsleep: boolean;
}

export type AnomalyId = 'clockBackwards' | 'sixFingers' | 'fanUpsideDown' | 'fishOutside' | 'boardMirrored' | 'studentsFacingYou';

export interface ClassroomView {
  scene: THREE.Scene;
  /** Resolves when models and textures are ready. Must never reject: fall back to primitives. */
  ready: Promise<void>;
  /** Seats where students sit: position is the floor point, rotationY faces the board. */
  seats: { position: THREE.Vector3; rotationY: number }[];
  /** The benchmate's seat, just to the player's right. */
  mateSeat: { position: THREE.Vector3; rotationY: number };
  /** Write text on the chalkboard (canvas texture, chalk look). Animate the writing. */
  writeBoard(title: string, lines: string[]): void;
  /** Fake wake-up: make exactly one thing wrong. null restores everything. */
  setAnomaly(id: AnomalyId | null): void;
  /** True when the raycast hits the current wrong thing. Be generous with hit volumes. */
  hitAnomaly(ray: THREE.Raycaster): boolean;
  update(dt: number, time: number, frame: ClassroomFrame): void;
  dispose(): void;
}
export type CreateClassroom = (renderer: THREE.WebGLRenderer) => ClassroomView;

export interface Character {
  /** Feet at the origin (seated characters: floor point under the seat), facing +Z. */
  group: THREE.Group;
  ready: Promise<void>;
  update(dt: number, time: number): void;
}
export interface Professor extends Character {
  setState(state: ProfState): void;
  /** Turn the head (and a little torso) toward a world point. weight 0..1 */
  lookAt(target: THREE.Vector3, weight: number): void;
  /** 0..1 mouth openness, set every frame. */
  speak(level: number): void;
  /** Fake wake-up anomaly: a sixth finger on a raised hand, readable from 5 m. */
  setSixFingers(on: boolean): void;
  /** Object to raycast for the hand. */
  hand: THREE.Object3D;
}
export interface Student extends Character {
  /** Standing only: how hard the arms wave, 0 to 1. */
  flail?: number;
  /** awake: small idles. nodding: head drops. asleep: face on the desk. nudge: elbow toward the player. staring: turned toward the camera, blank. */
  setMood(mood: 'awake' | 'nodding' | 'asleep' | 'nudge' | 'staring'): void;
}
export type CreateProfessor = () => Professor;
/** Standing students come without legs, so the race can give them its own. */
export type CreateStudent = (variant: number, standing?: boolean) => Student;

export interface DreamInput {
  /** -1..1 strafe and forward. */
  x: number;
  y: number;
  /** Look deltas in radians for this frame. */
  yaw: number;
  pitch: number;
}
export interface DreamView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  ready: Promise<void>;
  /** depth 0..1: deeper is stranger and puts the door farther away. seed varies the layout. */
  enter(theme: LectureId, depth: number, seed: number, pages?: number): void;
  /** Player controlled only when `input` is not null; otherwise the camera drifts forward gently. */
  update(dt: number, time: number, input: DreamInput | null): void;
  /** Distance in metres to the wake-up door. */
  doorDistance(): number;
  /** Signed angle in radians from view direction to door (for a compass cue). */
  doorBearing(): number;
  reachedDoor(): boolean;
  /** Lost pages of your notes float between you and the door. True on the frame you catch one. */
  takePage(): boolean;
  /** Pages still to catch before the door unlocks. While above 0, distance and bearing lead to the nearest page. */
  needs(): number;
  dispose(): void;
}
export type CreateDream = (renderer: THREE.WebGLRenderer) => DreamView;

/* ---------- UI ---------- */
export interface NoteEntry {
  factId: string;
  text: string;
  /** 0..1 how much of the line you were awake for. */
  heard: number;
  done: boolean;
}

export interface HudState {
  lidL: number; lidR: number;          // 0 closed .. 1 open
  strainL: number; strainR: number;    // 0..1 finger cramp, 1 = cramped
  crampL: boolean; crampR: boolean;
  /** Where he stands, so the hud can light the eye he sees. */
  profX?: number;
  neck: number;                        // -1..1, beyond +-1 the head hits the desk
  sleepiness: number;                  // 0..1
  suspicion: number;                   // 0..1, 1 = thrown out
  slapReady: number;                   // 0..1 cooldown
  timeLeft: number;                    // seconds
  progress: number;                    // 0..1
  profState: ProfState;
  /** What the professor is saying now. Blur and drop words by (1 - heardNow). */
  caption: string;
  heardNow: number;
  notes: NoteEntry[];
  mode: 'class' | 'dream' | 'fakeWake';
  dreamDepth: number;
  doorBearing: number;
  doorDistance: number;
  /** Lost notes to catch before the door opens. */
  pagesLeft?: number;
  /** Seconds until the alarm ends a dream level. */
  alarm?: number;
  day: Day;
  /** First lecture only: which HUD groups to show yet. All true otherwise. */
  reveal: { neck: boolean; slap: boolean; notes: boolean };
  /** The washroom pass can still be used. */
  pass?: boolean;
}

export type NightChoice = 'sleep' | 'reels' | 'assignment';
export interface NightResult { blocks: NightChoice[] }

export interface QuestionPrompt { fact: Fact; heard: number; seconds: number }
export interface Judgement {
  /** 0..1 correctness */
  score: number;
  verdict: 'correct' | 'bluff' | 'caught';
  /** The professor's spoken reply, one or two sentences. */
  reply: string;
  source: 'llm' | 'embedding' | 'rules';
  /** Address of the reply spoken aloud, when the server has a voice. */
  voice?: string;
}

export interface DayReport {
  day: Day; dayName: string; lectureTitle: string;
  survived: boolean;
  level?: number; stars?: number;
  /** Why it ended, when it ended early. */
  reason: string;
  heardPct: number; dreamSeconds: number; slaps: number; bluffs: number; suspicionPeak: number;
  notes: NoteEntry[];
}
export interface ExamItem { fact: Fact; lecture: LectureId; heard: number }
export interface ExamAnswer { item: ExamItem; answer: string; judgement: Judgement }

export type EndingId = 'topper' | 'larper' | 'dean' | 'scraped' | 'rested';
export interface EndingInfo {
  id: EndingId; grade: string; examPct: number;
  /** How much of examPct came from assignments done at night. */
  homework?: number;
  totalSleepBlocks: number; dreamSeconds: number; slaps: number; bluffsWon: number; daysSurvived: number;
}

export interface Settings { volume: number; captions: boolean; reducedMotion: boolean; webcam: boolean }

export interface UI {
  /** Title over the live 3D scene. Resolves with what the player picked. */
  title(info: { saveLevel: number | null; best: string | null; raceBest: string | null; stars: number[] }): Promise<'start' | 'continue' | number>;
  howTo(): Promise<void>;
  /** Night before: fill four 2-hour blocks, 11 PM to 7 AM. */
  night(day: Day, dayName: string): Promise<NightResult>;
  /** Short day card: "MONDAY 8:00 AM / Physics / twist". */
  dayCard(lecture: Lecture, level: number): Promise<void>;
  levelClear(r: { level: number; stars: number; title: string; line: string; joke: string; next: string }): Promise<'again' | 'on'>;
  showHud(on: boolean): void;
  hud(state: HudState): void;
  /** Resolves with the typed text, or '' on timeout. */
  ask(q: QuestionPrompt): Promise<string>;
  verdict(j: Judgement): Promise<void>;
  /** Short floating message, for example "CRAMP!" or "He is looking". */
  /** One instruction that stays until it is done. `keys` in [brackets] are drawn as keys. Null hides it. */
  coach(text: string | null, small?: string): void;
  /** The door closed before you got back. */
  raceEnd(r: { place: number; time: number }): Promise<'again' | 'on'>;
  toast(text: string, tone?: 'info' | 'bad' | 'good'): void;
  /** 'exam' skips straight to Friday. Offer it from Monday on, on every report before Thursday. */
  report(r: DayReport, canSkip: boolean): Promise<'next' | 'exam'>;
  exam(items: ExamItem[], judge: (item: ExamItem, answer: string) => Promise<Judgement>, notes: NoteEntry[]): Promise<ExamAnswer[]>;
  ending(e: EndingInfo): Promise<'again' | 'title'>;
  pause(): Promise<'resume' | 'title'>;
  settings: Settings;
  onSettings(cb: (s: Settings) => void): void;
  /** Touch buttons report here; key is one of Q W O P B Space. */
  onTouchKey(cb: (key: 'Q' | 'W' | 'O' | 'P' | 'B' | 'Space', down: boolean) => void): void;
}
export type CreateUI = (root: HTMLElement) => UI;

/* ---------- AI ---------- */
export interface AI {
  /** Loads the on-device model in the background. Must never throw. */
  warmUp(): void;
  status(): { llm: boolean; embedding: 'idle' | 'loading' | 'ready' | 'failed' };
  /** Judge an answer. Always resolves within 6 s: LLM, then on-device embeddings, then rules. */
  judge(q: { fact: Fact; answer: string; heard: number; lies: string[]; context: 'class' | 'exam' }): Promise<Judgement>;
}
export interface EyeTracker {
  /** Ask for the camera and start. Resolves false when refused or unsupported. */
  start(): Promise<boolean>;
  stop(): void;
  /** 0 closed .. 1 open per eye, plus head roll in radians. Null when no face is visible. */
  read(): { lidL: number; lidR: number; roll: number } | null;
}

/* ---------- Audio ---------- */
export type Sfx = 'slap' | 'headBang' | 'cramp' | 'gasp' | 'chalk' | 'bell' | 'alarm' | 'pageTurn' | 'pen' | 'elbow' | 'doorOpen' | 'fakeWake' | 'realWake' | 'suspicion' | 'correct' | 'caught' | 'click' | 'snore' | 'laugh';
export interface AudioEngine {
  /** Call from a user gesture. */
  unlock(): void;
  setVolume(v: number): void;
  play(s: Sfx, gain?: number): void;
  /** Ambient bed: classroom fan and murmur, dream pad, night crickets, title music. Crossfade. */
  ambience(kind: 'title' | 'classroom' | 'dream' | 'night' | 'exam' | 'race' | 'none', theme?: LectureId): void;
  /** Professor voice for a fact. Uses /audio/voice/<id>.mp3 when present, else synthesised mumbling. */
  say(factId: string, line: string, dur: number, url?: string): void;
  stopVoice(): void;
  /** 0 awake .. 1 asleep: low-pass and reverb everything from the classroom. */
  setDrowsy(v: number): void;
  /** Current voice loudness 0..1 for the mouth. */
  voiceLevel(): number;
}
