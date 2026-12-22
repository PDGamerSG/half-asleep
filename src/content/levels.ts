import type { Day, Lecture } from '../contracts';

/** One week, eight levels. Nights fall before the levels that start a new day. */
export interface Level { n: number; kind: 'lecture' | 'race' | 'dream' | 'exam'; day: Day; name: string; goal: string; img: 'week' | 'race' | 'dream' | 'hero'; night?: boolean }
export const LEVELS: Level[] = [
  { n: 1, kind: 'lecture', day: 1, name: 'First lecture', goal: 'Stay awake', img: 'week' },
  { n: 2, kind: 'race', day: 2, name: 'Overslept', goal: 'Hop to class', img: 'race', night: true },
  { n: 3, kind: 'lecture', day: 2, name: 'Warm room', goal: 'Open the right eye', img: 'week' },
  { n: 4, kind: 'dream', day: 3, name: 'Deep sleep', goal: 'Escape the dream', img: 'dream', night: true },
  { n: 5, kind: 'lecture', day: 3, name: 'Front bench', goal: 'Hold up your head', img: 'week' },
  { n: 6, kind: 'race', day: 4, name: 'Late again', goal: 'Beat faster hoppers', img: 'race', night: true },
  { n: 7, kind: 'lecture', day: 4, name: 'Lights off', goal: 'Survive the dark', img: 'hero' },
  { n: 8, kind: 'exam', day: 5, name: 'Surprise exam', goal: 'Read your own notes', img: 'hero', night: true },
];
/** The first level of a day, for weeks saved before there were levels. */
export const firstLevel = (day: Day): number => LEVELS.find((l) => l.day === day)!.n;

const card = (day: Day, dayName: string, title: string, twistName: string, twistHint: string): Lecture => ({ id: 'physics', day, dayName, title, twist: 'none', twistName, twistHint, facts: [] });
/** Levels without a professor still get a page on the calendar. */
export const CARDS: Record<number, Lecture> = {
  2: card(2, 'Late!', 'Tuesday, 7:58 AM. The corridor', 'Hop to Room 8', 'One leg is still asleep. The first two through the door are on time. Chai wakes the leg.'),
  4: card(3, 'Asleep', 'Tuesday night. Very deep', 'Escape the dream', 'Catch all 5 lost notes, then reach the door before the alarm.'),
  6: card(4, 'Late!!', 'Thursday, 7:59 AM. The corridor', 'Hop to Room 8, again', 'They have been practising. So have the obstacles.'),
};

export const lectureStars = (survived: boolean, heardPct: number): number => (!survived ? 0 : heardPct >= 85 ? 3 : heardPct >= 60 ? 2 : 1);
export const raceStars = (place: number): number => (place === 1 ? 3 : place === 2 ? 2 : 0);
export const dreamStars = (seconds: number, out: boolean): number => (!out ? 0 : seconds <= 22 ? 3 : seconds <= 33 ? 2 : 1);
export const examStars = (pct: number): number => (pct >= 80 ? 3 : pct >= 60 ? 2 : pct >= 40 ? 1 : 0);
