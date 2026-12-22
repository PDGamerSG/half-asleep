import * as THREE from 'three';
import type { AnomalyId, AudioEngine, Day, DayReport, HudState, Judgement, Lecture, NightResult, ProfState, UI } from '../contracts';
import { createAI, createEyeTracker } from '../ai';
import { createAudio } from '../audio';
import { createProfessor, createStudent } from '../characters';
import { createClassroom } from '../classroom';
import { LECTURES, lectureForDay } from '../content/lectures';
import { createDream, dreamLine } from '../dream';
import { Race } from '../race';
import { createUI } from '../ui';
import { Compositor, type EyeUniforms } from './compositor';
import { ContactShadows } from './contact';
import { buildExam, gradeExam, pickEnding } from './exam';
import { Input } from './input';
import { CARDS, dreamStars, examStars, lectureStars, LEVELS, raceStars, type Level } from '../content/levels';
import { finishLevel, loadBest, loadProgress, loadRaceBest, loadWeek, newWeek, openAll, saveBest, saveRaceBest, saveWeek, type WeekState } from './save';
import { LectureSim, mulberry, type SimEvent } from './sim';

const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const EXAM_DAY: Lecture = { id: 'physics', day: 5, dayName: 'Friday', title: 'Surprise exam', twist: 'exam', twistName: 'Surprise exam', twistHint: 'Open book. It is your own notebook. Good luck reading it.', facts: [] };
// The fish outside is left out: morning glare hides it.
const ANOMALIES: AnomalyId[] = ['clockBackwards', 'studentsFacingYou', 'fanUpsideDown', 'sixFingers', 'boardMirrored'];
/** From the front bench the other students and the clock are out of sight. */
const FRONT_ANOMALIES: AnomalyId[] = ['boardMirrored', 'sixFingers', 'fanUpsideDown'];
const TOUCH = matchMedia('(pointer: coarse)').matches;

type Scene = 'title' | 'idle' | 'lecture' | 'exam' | 'race' | 'dream';
const ALARM = 45;

export class Game {
  private renderer: THREE.WebGLRenderer;
  private comp: Compositor;
  private camera = new THREE.PerspectiveCamera(62, 1, 0.05, 120);
  private classroom; private dream; private prof; private students; private mate;
  private ui: UI; private audio: AudioEngine; private ai; private eyes; private input: Input;
  private shadows: ContactShadows;
  private scene: Scene = 'title';
  private sim: LectureSim | null = null;
  private frozen = false;
  private lecture: Lecture = LECTURES[0];
  private time = 0; private last = 0;
  private e: EyeUniforms = { lidL: 0, lidR: 1, dreamL: 1, dreamR: 0, sleep: 0.25, roll: 0, time: 0, flash: 0, cold: 0, danger: 0, title: 1 };
  private anomaly: AnomalyId | null = null;
  private dreamSeed = 1;
  private shake = 0; private pitch = 0; private lookX = 0; private lookY = 0;
  private mateState: 'awake' | 'asleep' | 'saved' | 'ignored' = 'awake';
  private mateNudge = 0;
  private lecturePromise: ((why: 'bell' | 'busted' | 'quit') => void) | null = null;
  /** 0..1 dread zoom: when he calls on you, the room narrows to him. */
  private focus = 0; private focusOn = false;
  /** Playtest bot only: sim steps per frame. */
  speed = 1;
  private hitStop = 0; private muffle = 0; private saidNeck = false; private fakes = 0;
  private lies: string[] = [];
  private charm = 0;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private tmp = new THREE.Vector3();
  private mateBox = new THREE.Box3();
  private dreamTalk = 0;
  readonly race: Race;
  private races = 0; private passUsed = false; private lessons = new Set<string>(); private live = 0; private lessonTurn = 0; private nap: { t: number; got: number; done: (out: boolean) => void } | null = null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.comp = new Compositor(this.renderer);
    this.ui = createUI(uiRoot); this.audio = createAudio(); this.ai = createAI(); this.eyes = createEyeTracker();
    this.input = new Input(canvas);
    this.race = new Race(uiRoot, this.audio);
    this.classroom = createClassroom(this.renderer);
    this.dream = createDream(this.renderer);
    this.prof = createProfessor();
    this.classroom.scene.add(this.prof.group);
    this.students = this.classroom.seats.slice(0, 13).map((s, i) => {
      const st = createStudent(1 + (i % 6));
      st.group.position.copy(s.position); st.group.rotation.y = s.rotationY; this.classroom.scene.add(st.group);
      return st;
    });
    this.mate = createStudent(0);
    this.mate.group.position.copy(this.classroom.mateSeat.position); this.mate.group.rotation.y = this.classroom.mateSeat.rotationY;
    this.classroom.scene.add(this.mate.group);
    this.shadows = new ContactShadows(this.students.length + 2);
    this.classroom.scene.add(this.shadows.mesh);
    [...this.students, this.mate].forEach((s, i) => this.shadows.set(i + 1, s.group.position.x, 0, s.group.position.z, 0.95, 0.8));
    this.camera.position.set(0, 1.22, 0);
    this.ui.onTouchKey((k, d) => this.input.setTouch(k, d));
    this.audio.setVolume(this.ui.settings.volume);
    this.ui.onSettings((s) => { this.audio.setVolume(s.volume); void this.webcam(s.webcam); });
    const unlock = () => this.audio.unlock();
    addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
    addEventListener('resize', () => this.resize());
    this.input.onEscape = () => void this.pause();
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.pause(); });
    canvas.addEventListener('webglcontextlost', () => { root.textContent = 'The lights went out. Reload to get back to class.'; document.body.classList.remove('ready'); });
    canvas.addEventListener('webglcontextrestored', () => document.body.classList.add('ready'));
    const root = document.getElementById('boot') ?? uiRoot;
    this.resize();
  }

  async run() {
    this.dream.enter('physics', 0.2, 3);
    await Promise.race([Promise.all([this.classroom.ready, this.dream.ready, this.prof.ready, this.mate.ready, this.race.ready, ...this.students.map((s) => s.ready)]), new Promise((r) => setTimeout(r, 15000))]);
    this.warm();
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
    document.body.classList.add('ready');
    this.ai.warmUp();
    for (;;) {
      this.setTitle();
      const save = loadWeek(), pick = await this.ui.title({ saveLevel: save?.level ?? null, best: loadBest(), raceBest: loadRaceBest()?.toFixed(1) ?? null, ...loadProgress(), unlock: openAll });
      this.audio.unlock();
      if (typeof pick !== 'number' || pick === save?.level) await this.week(pick !== 'start' && save ? save : newWeek());
      else await this.week({ ...newWeek(), level: pick, day: LEVELS[pick - 1]!.day }, true);
    }
  }

  /** Compile every shader before the first frame so nothing hitches mid-lecture. */
  private warm() {
    this.renderer.compile(this.classroom.scene, this.camera); this.renderer.compile(this.dream.scene, this.dream.camera); this.renderer.compile(this.race.scene, this.race.camera);
  }

  private setTitle() {
    this.scene = 'title'; this.sim = null; this.frozen = false; this.lecture = LECTURES[0];
    this.setAnomaly(null); this.ui.showHud(false); this.audio.stopVoice(); this.audio.ambience('title');
    this.dream.enter('physics', 0.2, 3);
    this.classroom.writeBoard('8:00 AM', ['Falling', '(asleep)']);
  }

  /* ---------- week ---------- */
  private async week(w: WeekState, jumped = false) {
    this.lies = w.lies;
    for (; ; jumped = false) {
      const level = LEVELS[w.level - 1]!;
      w.day = level.day; saveWeek(w);
      // Monday starts in the chair. The phone, and the choice, arrive once you know what sleep is worth.
      if (level.night && !jumped) w.nights[w.day - 1] = (await this.night(w.day, lectureForDay(w.day).dayName, level.kind === 'exam')).blocks;
      w.nights[w.day - 1] ??= ['sleep', 'reels', 'reels', 'reels'];
      saveWeek(w);
      if (level.kind === 'exam') return this.exam(w);
      if (level.kind === 'race') await this.raceLevel(level, w);
      else if (level.kind === 'dream') await this.dreamLevel(level, w);
      else {
        const lec = lectureForDay(w.day), r = await this.playLecture(lec, { blocks: w.nights[w.day - 1]! }, w.seed + w.day * 101, w.mateHelps, w.late, level.n);
        if (!r) { saveWeek(w); return; }
        w.notes.push(...r.report.notes); w.dreamSeconds += r.report.dreamSeconds; w.slaps += r.report.slaps; w.bluffsWon += r.report.bluffs;
        w.mateHelps = this.mateState !== 'ignored'; w.late = false;
        if (r.report.survived) w.daysSurvived++; else w.thrownOut++;
        this.scene = 'idle';
        const stars = lectureStars(r.report.survived, r.report.heardPct);
        finishLevel(level.n, stars);
        if (await this.ui.report({ ...r.report, level: level.n, stars }, w.day < 4) === 'exam') { w.level = 8; continue; }
      }
      w.level++;
    }
  }

  private async night(day: Day, dayName: string, exam: boolean): Promise<NightResult> {
    this.scene = 'idle'; this.ui.showHud(false); this.audio.ambience('night');
    return this.ui.night(day, exam ? 'Friday' : dayName);
  }

  private async exam(w: WeekState) {
    this.audio.ambience('exam'); this.scene = 'exam'; this.lecture = EXAM_DAY; this.audio.play('bell');
    await this.ui.dayCard(EXAM_DAY, 8);
    this.classroom.writeBoard('SURPRISE EXAM', ['No talking', 'No sleeping']);
    const items = buildExam(w.notes, w.seed);
    const answers = await this.ui.exam(items, async (item, answer) => {
      this.audio.stopVoice();
      const j = await this.ai.judge({ fact: item.fact, answer, heard: item.heard, lies: this.lies, context: 'exam' });
      if (j.voice) this.audio.say(`live${++this.live}`, j.reply, 0, j.voice);
      this.audio.play(j.verdict === 'caught' ? 'caught' : 'correct');
      return j;
    }, w.notes);
    this.audio.stopVoice();
    const blocks = w.nights.flat().filter(Boolean);
    const examPct = gradeExam(answers, blocks.filter((b) => b === 'assignment').length);
    const sleepBlocks = blocks.filter((b) => b === 'sleep').length;
    const bluffsWon = w.bluffsWon + answers.filter((a) => a.judgement.verdict === 'bluff').length;
    const end = pickEnding({ examPct, sleepBlocks, thrownOut: w.thrownOut, bluffsWon });
    saveWeek(null); finishLevel(8, examStars(examPct));
    const best = parseInt(loadBest() ?? '-1', 10);
    if (examPct > best) saveBest(`${examPct}%`);
    this.scene = 'title'; this.audio.ambience('title');
    const next = await this.ui.ending({ id: end.id, grade: end.grade, examPct, homework: examPct - gradeExam(answers, 0), totalSleepBlocks: sleepBlocks, dreamSeconds: w.dreamSeconds, slaps: w.slaps, bluffsWon, daysSurvived: w.daysSurvived });
    if (next === 'again') await this.week(newWeek());
  }

  /* ---------- race ---------- */
  private async runRace(seed: number, hard: number) {
    this.ui.showHud(false); this.scene = 'race'; this.e.flash = 1; this.audio.setDrowsy(0); this.audio.stopVoice();
    const going = this.race.start(seed, hard);
    setTimeout(() => { if (this.race.running) this.audio.say('race', '', 2); }, 5200);
    const r = await going, best = r.won && r.time < (loadRaceBest() ?? Infinity);
    if (best) saveRaceBest(r.time);
    return { ...r, best };
  }
  /** Levels 2 and 6. Sleep decides how quick the others look. */
  private async raceLevel(level: Level, w: WeekState) {
    this.scene = 'idle'; this.audio.play('alarm');
    await this.ui.dayCard(CARDS[level.n]!, level.n);
    const tired = w.nights[w.day - 1]!.includes('sleep') ? 0 : 0.6;
    for (let n = 0; ; n++) {
      const r = await this.runRace(w.seed + level.n * 17 + n * 31, tired + (level.n > 2 ? 0.8 : 0)), stars = raceStars(r.place);
      this.scene = 'idle'; this.audio.play('doorOpen'); this.audio.stopVoice(); if (!r.won) this.audio.say('racelose', 'The door is closed.', 4);
      finishLevel(level.n, stars); w.late = !r.won;
      const NTH = ['', 'First', 'Second', 'Third', 'Last'][r.place];
      if (await this.ui.levelClear({ level: level.n, stars, title: r.won ? `${NTH}. On time.` : `${NTH}. Late.`, line: `Washroom to Room 8 in ${r.time.toFixed(1)} seconds.${r.best ? ' Your best yet.' : ''}`,
        joke: r.won ? 'He wrote "present" in very small letters.' : 'Go in late and he will be watching you from the start.', next: r.won ? 'Go to class' : 'Go in late' }) === 'on') return;
    }
  }
  /** Level 4. The whole night is one dream, and an alarm is coming. */
  private async dreamLevel(level: Level, w: WeekState) {
    this.scene = 'idle'; this.audio.stopVoice();
    await this.ui.dayCard(CARDS[level.n]!, level.n);
    for (let n = 0; ; n++) {
      this.lecture = LECTURES[1]!; this.dream.enter('history', 0.45, w.seed + 7 + n * 13, 5);
      this.e.lidL = this.e.lidR = 0; this.e.dreamL = this.e.dreamR = 1; this.e.flash = 1; this.input.clear(); this.dreamTalk = 6;
      this.audio.ambience('dream', 'history'); this.audio.play('snore', 0.35); this.scene = 'dream'; this.ui.showHud(true);
      this.ui.coach('Catch 5 lost notes.', TOUCH ? 'Steer with the eye buttons. Then find the door.' : 'Steer with the arrow keys or the mouse. Then find the door.');
      const nap = { t: 0, got: 0, done: (_: boolean) => {} }, out = await new Promise<boolean>((res) => { nap.done = res; this.nap = nap; });
      this.nap = null; this.scene = 'idle'; this.e.flash = 1; this.ui.coach(null); this.ui.showHud(false); this.audio.setDrowsy(0); this.audio.ambience('night'); this.audio.play(out ? 'realWake' : 'alarm');
      const stars = dreamStars(nap.t, out); finishLevel(level.n, stars);
      if (await this.ui.levelClear({ level: level.n, stars, title: out ? 'You woke up.' : 'The alarm found you first.', line: out ? `Out of the dream in ${nap.t.toFixed(1)} seconds.` : `${nap.got} of 5 notes. The rest are still in there.`,
        joke: out ? 'In your own bed, which is a first this week.' : 'It has been ringing since 6. Your roommate has moved out.', next: 'Go to class' }) === 'on') return;
    }
  }
  private stepNap(dt: number) {
    const n = this.nap, d = this.dream; if (!n) return;
    n.t += dt; d.update(dt, this.time, this.input.dream(dt));
    if (d.takePage()) { n.got++; this.ui.coach(null); this.audio.play('correct'); this.audio.play('pageTurn'); }
    this.dreamTalk -= dt; if (this.dreamTalk < 0) { this.dreamTalk = 8; this.ui.toast(`"${dreamLine(this.lecture.id, Math.floor(this.time))}"`, 'info'); }
    const h = this.hud; h.mode = 'dream'; h.dreamDepth = 0.45; h.doorBearing = d.doorBearing(); h.doorDistance = d.doorDistance(); h.pagesLeft = d.needs(); h.alarm = Math.max(0, ALARM - n.t); this.ui.hud(h);
    if (n.t > 0.5 && d.reachedDoor()) { this.audio.play('doorOpen'); n.done(true); this.nap = null; } else if (n.t >= ALARM) { n.done(false); this.nap = null; }
  }
  /** Out of the room. Two late students get back in, and the lecture goes on without you until then. */
  private async washroom(kicked: boolean) {
    const sim = this.sim; if (!sim) return;
    this.frozen = true; this.focusOn = true; this.races++; this.passUsed = true; this.ui.coach(null);
    this.audio.stopVoice(); this.audio.say(kicked ? 'wash' : 'pass', kicked ? 'Get out. Wash your face.' : 'Fine. Go.', 4);
    this.ui.toast(kicked ? 'GET OUT. Wash your face. First two back get in.' : 'Two minutes. First two back get in.', kicked ? 'bad' : 'info');
    await new Promise((r) => setTimeout(r, 3000));
    if (this.sim !== sim) return;
    let r = await this.runRace(sim.cfg.seed + this.races * 31, (sim.cfg.day - 1) * 0.5);
    this.focusOn = false; this.focus = 0;
    while (!r.won) {
      this.scene = 'idle'; this.audio.say('racelose', 'The door is closed.', 4);
      if (await this.ui.raceEnd(r) === 'on') { this.scene = 'lecture'; this.lecturePromise?.('busted'); return; }
      r = await this.runRace(sim.cfg.seed + ++this.races * 31, (sim.cfg.day - 1) * 0.5);
    }
    this.scene = 'lecture'; this.e.flash = 1; this.input.clear(); sim.rejoin(); this.prof.setState('lecturing'); this.setAnomaly(null);
    this.audio.ambience('classroom', this.lecture.id); this.audio.play('doorOpen'); this.audio.say('racewin', 'You are back.', 5.6);
    this.ui.showHud(true); this.ui.toast(`Back in class, ${r.place === 1 ? 'first' : 'second'}. Your face is wet and you are awake.`, 'good');
    setTimeout(() => { if (this.sim === sim) this.frozen = false; }, 900);
  }

  /** The first lesson, one thing at a time. The lecture waits until your hands understand. */
  private async teach(sim: LectureSim) {
    const until = async (ok: () => boolean, holdFor: number, max = 9000) => {
      let held = 0, waited = 0;
      while (held < holdFor && waited < max && this.sim === sim) { await new Promise((r) => setTimeout(r, 50)); if (this.frozen) continue; waited += 50 * this.speed; if (ok()) held += 50 * this.speed; }
    };
    sim.hold = true; sim.lid.L = sim.lid.R = 0.3;
    const l = () => sim.lid.L > 0.6, r = () => sim.lid.R > 0.6, both = this.webcamOn ? 'Open both eyes.' : TOUCH ? 'Hold both eye buttons.' : 'Hold [Q] and [P] together.';
    this.audio.say('coach', 'Hold your eyes open. Yes. With your hands.', 3.4);
    this.ui.coach(both, 'They are your eyelids. This is your life now.'); await until(() => l() && r(), 700);
    this.audio.play('correct', 0.7);
    this.ui.coach(this.webcamOn ? 'Now close one eye.' : TOUCH ? 'Let go of one.' : 'Now let go of one key.', 'That half of you starts dreaming. The other half stays in class.'); await until(() => l() !== r(), 1000);
    this.audio.play('correct', 0.7);
    this.ui.coach('One open eye is enough today.', 'Swap eyes before your finger cramps. A resting eye makes you less sleepy.'); await until(() => l() || r(), 3200);
    if (this.sim !== sim) return;
    this.ui.coach(null); sim.hold = false;
  }
  private lesson(id: string, text: string, small: string, ms = 4200) {
    if (this.lessons.has(id) || this.lecture.day > 3) return;
    if (this.sim?.mode !== 'class' && id !== 'dream') return;
    this.lessons.add(id); this.ui.coach(text, small);
    const turn = ++this.lessonTurn; setTimeout(() => { if (this.lessonTurn === turn) this.ui.coach(null); }, ms);
  }

  /* ---------- lecture ---------- */
  private async playLecture(lec: Lecture, night: NightResult, seed: number, mateHelps: boolean, late: boolean, level: number): Promise<{ report: DayReport } | null> {
    this.lecture = lec; this.scene = 'idle'; this.dreamSeed = seed;
    this.audio.play('alarm');
    this.classroom.writeBoard(lec.title.split(':')[1]?.trim() ?? lec.title, [lec.dayName, '8:00 AM']);
    this.dream.enter(lec.id, 0.15, seed);
    this.mateState = 'awake'; this.mateNudge = 0; this.setAnomaly(null);
    this.charm = night.blocks.filter((b) => b === 'reels').length;
    await this.ui.dayCard(lec, level);
    const sim = new LectureSim({ day: lec.day, lecture: lec, night, seed, mateHelps, tutorial: lec.day === 1 });
    this.hud.reveal.slap = false; this.hitStop = 0;
    this.sim = sim; this.scene = 'lecture'; this.frozen = false; this.input.clear();
    this.prof.setState('lecturing');
    this.audio.ambience('classroom', lec.id); this.audio.play('bell', 0.6);
    this.audio.say(lec.day % 2 ? 'start1' : 'start2', '', 3);
    this.ui.showHud(true);
    if (this.ui.settings.webcam) void this.webcam(true);
    this.saidNeck = lec.day < 3 || this.webcamOn; this.races = 0; this.passUsed = false; this.lessons.clear();
    if (late) { sim.suspicion = 0.4; this.ui.toast('Late. He saw you sneak in.', 'bad'); }
    this.hud.alarm = undefined;
    if (lec.day === 1) void this.teach(sim);
    const why = await new Promise<'bell' | 'busted' | 'quit'>((res) => { this.lecturePromise = res; });
    this.lecturePromise = null; this.focusOn = false; this.ui.showHud(false); this.audio.stopVoice(); this.setAnomaly(null); this.audio.setDrowsy(0); this.ui.coach(null);
    if (why === 'quit') { this.sim = null; return null; }
    const heard = lec.facts.map((f) => sim.notes.find((n) => n.factId === f.id) ?? { factId: f.id, text: f.note, heard: 0, done: true });
    const report: DayReport = {
      day: lec.day, dayName: lec.dayName, lectureTitle: lec.title, survived: why === 'bell',
      reason: why === 'busted' ? 'Removed from class for sleeping with commitment.' : '',
      heardPct: Math.round((heard.reduce((s, n) => s + n.heard, 0) / heard.length) * 100),
      dreamSeconds: Math.round(sim.dreamSeconds), slaps: sim.slaps, bluffs: sim.bluffs, suspicionPeak: sim.suspicionPeak, notes: heard,
    };
    this.sim = null;
    return { report };
  }

  private onEvent(ev: SimEvent) {
    const a = this.audio, ui = this.ui, sim = this.sim!;
    switch (ev.type) {
      case 'fact': a.say(ev.fact.id, ev.fact.line, ev.fact.dur); this.classroom.writeBoard(this.lecture.title.split(':')[1]?.trim() ?? '', sim.notes.slice(-3).map((n) => n.text)); break;
      case 'factDone': if (sim.factIndex === 2 && this.mateState === 'awake' && this.lecture.twist !== 'frontBench') { this.mateState = 'asleep'; ui.toast('Your benchmate is gone. ' + (TOUCH ? 'Tap' : 'Click') + ' to elbow them awake.', 'info'); a.play('snore', 0.5); } break;
      case 'question': void this.question(ev.fact, ev.heard); break;
      case 'prof': this.prof.setState(ev.state); if (ev.state === 'turning') { a.play('suspicion', 0.6); this.lesson('look', 'He is turning round. Eye open!', this.lecture.day === 1 ? 'Any eye. Just look alive.' : 'He only sees the eye on his side of the room.', 3200); } if (ev.state === 'writing') { a.play('chalk', 0.5); if (this.lessons.has('look')) this.lesson('rest', 'He is facing the board. Rest an eye.', 'This is how you survive a lecture.', 3400); } break;
      case 'cramp': a.play('cramp'); break;
      case 'headBang': a.play('headBang'); this.shake = 1; this.hitStop = 0.12; this.muffle = 0.3; ui.toast('Forehead, meet desk.', 'bad'); break;
      case 'microsleep': ui.toast('Your body has made a decision.', 'bad'); break;
      case 'slap':
        a.play('slap', ev.ghost ? 0.35 : 1); this.shake = Math.max(this.shake, 0.7); this.e.flash = ev.ghost ? 0.15 : 0.55; if (!ev.ghost) { this.hitStop = 0.09; this.muffle = 0.25; }
        if (ev.ghost) ui.toast('Your hand goes straight through your face.', 'info'); else if (ev.seen) ui.toast('He saw that.', 'bad');
        break;
      case 'asleep': a.setDrowsy(1); a.ambience('dream', this.lecture.id); a.play('snore', 0.35); this.dreamTalk = 5; this.input.clear(); ui.coach(null); this.lesson('dream', 'You fell asleep.', TOUCH ? 'Steer with the eye buttons. Catch 3 lost notes to unlock the door.' : 'Steer with the arrow keys or the mouse. Catch 3 lost notes to unlock the door.', 4500); break;
      case 'blindSide': ui.toast(ev.needs === 'ANY' ? 'He is looking at you. Open an eye.' : ev.needs === 'BOTH' ? 'He is right in front of you. Both eyes open.' : `He can only see your ${ev.needs} eye. Open that one.`, 'bad'); break;
      case 'realWake':
        a.setDrowsy(0); a.ambience('classroom', this.lecture.id); a.play(ev.how === 'elbow' ? 'elbow' : 'realWake'); a.play('gasp', 0.8);
        this.e.flash = 1; this.shake = 0.6; this.setAnomaly(null); this.mateNudge = ev.how === 'elbow' ? 1.6 : 0;
        if (ev.how === 'elbow') ui.toast('Elbow. You owe them.', 'good'); if (ev.how === 'anomaly') ui.toast('That was a dream. This one is real. Probably.', 'good');
        this.dream.enter(this.lecture.id, clamp01(0.2 + sim.dreams * 0.22), ++this.dreamSeed); break;
      case 'fakeWake':
        a.setDrowsy(0.12); a.ambience('classroom', this.lecture.id); a.play('fakeWake'); a.play('gasp', 0.8); this.e.flash = 1; this.shake = 0.6;
        const pool = this.lecture.twist === 'frontBench' ? FRONT_ANOMALIES : ANOMALIES;
        this.setAnomaly(this.fakes > 0 ? pool[(this.dreamSeed + sim.dreams) % pool.length] : pool === ANOMALIES ? 'studentsFacingYou' : 'boardMirrored'); this.input.clear();
        if (this.fakes++ < 2) ui.toast('Your eyes stay open by themselves. Suspicious. ' + (TOUCH ? 'Tap' : 'Click') + ' what is wrong here.', 'info');
        this.dream.enter(this.lecture.id, clamp01(0.3 + sim.dreams * 0.2), ++this.dreamSeed); break;
      case 'sinkBack': a.setDrowsy(1); a.ambience('dream', this.lecture.id); this.setAnomaly(null); ui.toast('You never woke up.', 'bad'); break;
      case 'busted': this.frozen = true; this.focusOn = true; a.play('caught'); this.prof.setState('angry'); void this.washroom(true); break;
      case 'bell': this.frozen = true; a.play('bell'); ui.toast('The bell. You lived.', 'good'); setTimeout(() => this.lecturePromise?.('bell'), 1700); break;
    }
  }

  private async question(fact: Lecture['facts'][number], heard: number) {
    const sim = this.sim; if (!sim) return;
    this.frozen = true; this.focusOn = true; this.ui.showHud(false); this.prof.setState('asking'); this.audio.stopVoice();
    this.audio.say('attention', 'You. Third bench. Stand up.', 2.4); this.audio.play('gasp');
    const answer = await this.ui.ask({ fact, heard, seconds: 20 });
    this.ui.toast('He is considering this.', 'info'); this.audio.play('chalk', 0.4);
    const still = setTimeout(() => this.ui.toast('He is still considering this.', 'info'), 2200);
    let [j]: [Judgement, unknown] = await Promise.all([this.ai.judge({ fact, answer, heard, lies: this.lies, context: 'class' }), new Promise((r) => setTimeout(r, 900))]);
    clearTimeout(still);
    // A night of reels makes you strangely convincing.
    if (j.verdict === 'caught' && j.score > 0.2 && answer.trim().length > 12 && this.charm >= 2) j = { ...j, verdict: 'bluff' };
    if (j.verdict === 'bluff' || j.verdict === 'caught') { if (answer.trim()) this.lies.push(`${fact.question} "${answer.trim().slice(0, 90)}"`); if (this.lies.length > 6) this.lies.shift(); }
    if (j.verdict === 'caught') { this.prof.setState('angry'); this.audio.play('laugh', 0.5); } else this.audio.play('correct');
    if (j.voice) this.audio.say(`live${++this.live}`, j.reply, 0, j.voice);
    else if (j.verdict === 'caught') this.audio.say('caught', 'Were you sleeping in my class?', 2.5); else this.audio.say('good', 'Hm. Acceptable.', 1.6);
    await this.ui.verdict(j); if (j.voice) this.audio.stopVoice(); this.focusOn = false; this.ui.showHud(true);
    if (this.sim !== sim) return;
    this.input.clear(); this.frozen = false; sim.applyJudgement(j); this.prof.setState(sim.prof.state);
  }

  private setAnomaly(id: AnomalyId | null) {
    this.anomaly = id; this.classroom.setAnomaly(id); this.prof.setSixFingers(id === 'sixFingers');
    for (const s of this.students) s.setMood(id === 'studentsFacingYou' ? 'staring' : 'awake');
  }
  private hitAnomaly() {
    if (!this.anomaly) return false;
    if (this.anomaly === 'sixFingers') { this.tmp.setFromMatrixPosition(this.prof.hand.matrixWorld); return this.ray.ray.distanceToPoint(this.tmp) < 0.7; }
    if (this.anomaly === 'studentsFacingYou') return this.students.some((s) => { this.tmp.copy(s.group.position); this.tmp.y = 1.05; return this.ray.ray.distanceToPoint(this.tmp) < 0.4; });
    return this.classroom.hitAnomaly(this.ray);
  }

  private pausing = false;
  private async pause() {
    if (this.scene !== 'lecture' || !this.sim || this.frozen || this.pausing) return;
    this.pausing = true; this.frozen = true; this.audio.setDrowsy(0.8);
    const r = await this.ui.pause();
    this.pausing = false; this.frozen = false; this.input.clear(); this.audio.setDrowsy(this.sim?.mode === 'dream' ? 1 : 0);
    if (r === 'title') this.lecturePromise?.('quit');
  }
  private webcamOn = false;
  private async webcam(on: boolean) {
    if (on === this.webcamOn) return;
    this.webcamOn = on;
    if (!on) { this.eyes.stop(); return; }
    if (!(await this.eyes.start())) { this.webcamOn = false; this.ui.toast('No camera. Fingers it is.', 'bad'); }
    else this.ui.toast('Your real eyelids are now the controller.', 'good');
  }

  /* ---------- frame ---------- */
  private resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.fov = this.camera.aspect < 1 ? 78 : 62; this.camera.updateProjectionMatrix(); this.dream.camera.aspect = this.camera.aspect; this.dream.camera.updateProjectionMatrix(); this.comp.resize(); }

  private frame(now: number) {
    const real = Math.min(0.25, (now - this.last) / 1000); this.last = now;
    const dt = Math.min(0.05, real); this.time += dt;
    const sim = this.sim, e = this.e;
    this.hitStop = Math.max(0, this.hitStop - real); this.muffle = Math.max(0, this.muffle - real);
    for (let n = this.speed; n > 0 && sim && this.scene === 'lecture' && !this.frozen && this.hitStop <= 0; n--) {
      if (!this.saidNeck && sim.t > 1 && sim.mode === 'class') { this.saidNeck = true; this.lesson('neck', TOUCH ? 'Your head is heavy. Balance it.' : 'Your head is heavy. Tap [W] and [O].', 'W tips it left, O tips it right. Keep it off the desk.'); }
      const eyes = this.webcamOn ? this.eyes.read() : null;
      sim.step(dt, this.input.sim(sim.mode === 'dream' ? null : eyes));
      for (const ev of sim.drain()) this.onEvent(ev);
      if (sim.sleep > 0.7 && sim.mode === 'class' && !sim.hold) this.lesson('slap', TOUCH ? 'Too sleepy. Slap yourself.' : 'Too sleepy. [Space] slaps you.', 'Everyone hears it. Do it when he is not looking.', 3800);
      if (this.input.takePass() && sim.mode === 'class' && !sim.hold && !this.passUsed && !this.frozen) void this.washroom(false);
      this.clicks(sim);
    }
    this.updateEyes(dt);
    if (this.scene === 'race') { this.race.update(dt, this.time); e.lidL = e.lidR = 1; e.dreamL = e.dreamR = 0; e.sleep = 0; e.danger = 0; this.comp.render({ scene: this.race.scene, camera: this.race.camera }, this.dream, e, real); return; }
    if (this.scene === 'dream') { for (let n = this.speed; n > 0; n--) this.stepNap(dt); this.comp.render({ scene: this.classroom.scene, camera: this.camera }, this.dream, e, real); return; }
    this.updateWorld(dt); this.updateHud();
    this.comp.render({ scene: this.classroom.scene, camera: this.camera }, this.dream, e, real);
  }

  private clicks(sim: LectureSim) {
    if (!this.input.takeClick() || sim.mode === 'dream') return;
    this.ndc.set(this.input.tap.x, this.input.tap.y); this.ray.setFromCamera(this.ndc, this.camera);
    if (sim.mode === 'fakeWake') { if (this.hitAnomaly()) sim.spotAnomaly(); else this.ui.toast('That looks normal. Does it?', 'info'); return; }
    if (this.mateState === 'asleep') {
      this.mateBox.setFromObject(this.mate.group).expandByScalar(0.12);
      if (this.ray.ray.intersectsBox(this.mateBox)) { this.mateState = 'saved'; this.audio.play('elbow'); this.ui.toast('They will remember that.', 'good'); }
    }
  }

  private updateEyes(dt: number) {
    const e = this.e, sim = this.sim; e.time = this.time;
    e.flash = damp(e.flash, 0, 3.4, dt); this.shake = damp(this.shake, 0, 5, dt);
    if (sim && this.scene === 'lecture') {
      const asleep = sim.mode === 'dream';
      const wide = this.frozen && !this.pausing && !asleep;
      const flutter = sim.sleep > 0.5 ? Math.sin(this.time * 23) * 0.02 * sim.sleep : 0;
      const set = (lid: number) => (wide ? 1 : clamp01(lid + (lid > 0.1 && lid < 0.95 ? flutter : 0)));
      e.lidL = damp(e.lidL, asleep ? 0 : set(sim.lid.L), 26, dt); e.lidR = damp(e.lidR, asleep ? 0 : set(sim.lid.R), 26, dt);
      if (e.lidL < 0.006) e.lidL = 0; if (e.lidR < 0.006) e.lidR = 0;
      const deep = clamp01((sim.sleep - 0.06) * 6);
      const target = (lid: number) => (asleep ? 1 : wide ? 0 : lid < 0.22 ? 0.94 * deep : 0);
      e.dreamL = damp(e.dreamL, target(sim.lid.L), target(sim.lid.L) > e.dreamL ? 3.2 : 9, dt);
      e.dreamR = damp(e.dreamR, target(sim.lid.R), target(sim.lid.R) > e.dreamR ? 3.2 : 9, dt);
      e.sleep = damp(e.sleep, asleep ? 0 : sim.sleep, 2, dt);
      e.danger = damp(e.danger, asleep ? sim.suspicion * 0.5 : Math.max(0, sim.suspicion - 0.35) * 1.4, 4, dt);
      e.title = 0; e.cold = damp(e.cold, 0, 3, dt);
      this.audio.setDrowsy(asleep || this.muffle > 0 ? 1 : sim.mode === 'fakeWake' ? 0.12 : clamp01(1 - Math.max(sim.lid.L, sim.lid.R) * 2.2) * 0.8 + sim.sleep * 0.12);
    } else if (this.scene === 'dream') { e.lidL = e.lidR = 0; e.dreamL = e.dreamR = 1; e.sleep = e.title = 0; e.danger = damp(e.danger, this.nap && this.nap.t > ALARM - 12 ? 0.5 : 0, 2, dt); e.cold = 0;
    } else {
      const title = this.scene === 'title', breath = Math.sin(this.time * 0.55) * 0.5 + 0.5;
      e.lidL = damp(e.lidL, title ? 0 : 1, 3, dt); e.lidR = damp(e.lidR, title ? 0.86 + breath * 0.14 : 1, 3, dt);
      if (e.lidL < 0.006) e.lidL = 0;
      e.dreamL = damp(e.dreamL, title ? 1 : 0, 2.4, dt); e.dreamR = damp(e.dreamR, 0, 5, dt);
      e.sleep = damp(e.sleep, title ? 0.12 : 0, 2, dt); e.danger = damp(e.danger, 0, 4, dt); e.cold = damp(e.cold, this.scene === 'exam' ? 1 : 0, 2, dt); e.title = title ? 1 : 0;
    }
  }

  private updateWorld(dt: number) {
    const sim = this.sim, t = this.time, cam = this.camera, front = this.scene === 'lecture' && this.lecture.twist === 'frontBench';
    const reduced = this.ui.settings.reducedMotion ? 0.25 : 1;
    const neck = sim && this.scene === 'lecture' && sim.mode !== 'dream' ? sim.neck : 0;
    const sleepy = sim ? sim.sleep : 0.15;
    this.lookX = damp(this.lookX, this.input.pointer.x * 0.22, 4, dt); this.lookY = damp(this.lookY, this.input.pointer.y * 0.1, 4, dt);
    const nod = Math.max(0, Math.sin(t * 0.9)) ** 3 * sleepy * 0.1;
    this.pitch = damp(this.pitch, -0.03 - nod - Math.abs(neck) * 0.12, 5, dt);
    const sh = this.shake * reduced;
    cam.position.set(neck * 0.16 + Math.sin(t * 0.43) * 0.008, 1.22 - Math.abs(neck) * 0.09 - nod * 0.4 + Math.sin(t * 1.3) * 0.004, (front ? -3.4 : 0) + Math.sin(sh * 20) * 0.02 * sh);
    cam.rotation.set(this.pitch + this.lookY + Math.sin(t * 61) * 0.02 * sh, -this.lookX, -neck * 0.5 * (reduced < 1 ? 0.6 : 1) + Math.sin(t * 47) * 0.045 * sh, 'YXZ');
    const profX = sim ? sim.prof.x : Math.sin(t * 0.16) * 1.1 + 1.5;
    this.focus = damp(this.focus, this.focusOn ? 1 : 0, this.focusOn ? 2.6 : 5, dt);
    if (this.focus > 0.002) {
      const f = this.focus * this.focus * (3 - 2 * this.focus), wide = cam.aspect > 1;
      const base = wide ? 62 : 78, near = front ? 0.35 : 1;
      cam.position.z -= 1.5 * f * near; cam.position.y += 0.16 * f;
      // Aim left of him so he owns the right side of the frame and the slate gets the left.
      const dx = profX - cam.position.x, dz = -5.4 - cam.position.z;
      const yaw = Math.atan2(-dx, -dz) + (wide ? Math.atan(0.74 * cam.aspect * Math.tan(THREE.MathUtils.degToRad((base - (front ? 6 : 24)) / 2))) : 0);
      cam.rotation.y += (yaw - cam.rotation.y) * f; cam.rotation.x += (Math.atan2(1.46 - cam.position.y, Math.hypot(dx, dz)) - (wide ? 0.05 : 0.2) - cam.rotation.x) * f; cam.rotation.z *= 1 - f;
      cam.fov = base - (front ? 6 : 24) * f; cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    const st: ProfState = sim ? sim.prof.state : this.scene === 'exam' ? 'staring' : Math.sin(t * 0.21) > 0.55 ? 'writing' : 'lecturing';
    if (!sim) this.prof.setState(st);
    this.prof.group.position.set(profX, 0, -5.4); this.shadows.set(0, profX, 0, -5.4, 0.95, 0.7);
    const watching = st === 'staring' || st === 'turning' || st === 'asking' || st === 'angry';
    this.prof.lookAt(cam.position, watching ? 1 : 0.12);
    this.prof.speak(this.audio.voiceLevel()); this.prof.update(dt, t);
    this.mateNudge = Math.max(0, this.mateNudge - dt);
    this.mate.setMood(this.anomaly === 'studentsFacingYou' ? 'staring' : this.mateNudge > 0 ? 'nudge' : this.mateState === 'asleep' ? 'asleep' : 'awake');
    this.mate.update(dt, t); for (const s of this.students) s.update(dt, t);
    this.classroom.update(dt, t, { day: this.lecture.day, twist: this.lecture.twist, headRoll: neck * 0.5, sleepiness: sleepy, profX, profState: st, profSpeaking: this.audio.voiceLevel(), progress: sim ? sim.progress : 0.02, mateAsleep: this.mateState === 'asleep' });
    if (this.e.dreamL > 0.004 || this.e.dreamR > 0.004) {
      const walking = sim?.mode === 'dream' && !this.frozen;
      this.dream.update(dt, t, walking ? this.input.dream(dt) : null);
      if (walking && sim) {
        if (this.dream.takePage()) { this.ui.coach(null); const n = sim.recover(); this.audio.play('correct'); this.audio.play('pageTurn'); this.ui.toast(n ? `Note recovered: ${n.text}` : 'A page of your notes. Mostly drawings.', 'good'); }
        if (this.dream.reachedDoor()) { this.audio.play('doorOpen'); sim.throughDoor(); for (const ev of sim.drain()) this.onEvent(ev); }
        this.dreamTalk -= dt;
        if (this.dreamTalk < 0) { this.dreamTalk = 7; this.ui.toast(`"${dreamLine(this.lecture.id, Math.floor(t))}"`, 'info'); }
      }
    }
  }

  private hud: HudState = { lidL: 1, lidR: 1, strainL: 0, strainR: 0, crampL: false, crampR: false, neck: 0, sleepiness: 0, suspicion: 0, slapReady: 1, timeLeft: 0, progress: 0, profState: 'lecturing', caption: '', heardNow: 1, notes: [], mode: 'class', dreamDepth: 0, doorBearing: 0, doorDistance: 0, day: 1, reveal: { neck: true, slap: true, notes: true } };
  private updateHud() {
    const s = this.sim; if (!s || this.scene !== 'lecture') return;
    const h = this.hud;
    h.lidL = s.lid.L; h.lidR = s.lid.R; h.strainL = s.strain.L; h.strainR = s.strain.R; h.crampL = s.cramp.L > 0; h.crampR = s.cramp.R > 0;
    h.neck = s.neck; h.sleepiness = s.sleep; h.suspicion = s.suspicion; h.slapReady = s.slapReady; h.timeLeft = s.timeLeft; h.progress = s.progress;
    h.profState = s.prof.state; h.caption = this.ui.settings.captions ? s.fact?.line ?? '' : ''; h.heardNow = s.heardNow; h.notes = s.notes; h.mode = s.mode;
    h.dreamDepth = s.dreamDepth; h.doorBearing = this.dream.doorBearing(); h.doorDistance = this.dream.doorDistance(); h.pagesLeft = this.dream.needs(); h.day = this.lecture.day;
    const first = this.lecture.day === 1;
    h.reveal.neck = this.lecture.day >= 3; h.reveal.slap ||= !first || s.sleep > 0.7 || s.t > 22; h.reveal.notes = !s.hold; h.pass = !this.passUsed && !s.hold && (!first || s.t > 14);
    h.profX = s.prof.x; this.ui.hud(h);
  }

  /** Development hooks for automated playtests. Stripped from production by the caller. */
  debug() { return { game: this, sim: () => this.sim, renderer: this.renderer, eyes: this.e }; }
}
