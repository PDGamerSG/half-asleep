import type { LectureId } from '../contracts';

const LINES: Record<LectureId, string[]> = {
  physics: [
    'An object at rest will stay at rest. I am looking at one.',
    'The pencils are not falling. The floor is just late.',
    'Your chair has left. It said it needed space.',
    'Every action has an equal and opposite nap.',
    'Do not look down. Down has been cancelled for today.',
    'The fan is not turning. You are.',
    'You have great potential energy. You have had it for years.',
    'If you wake up while falling, please return the desk.',
    'I weigh nothing here. My disappointment is unchanged.',
    'Gravity is only a rule. You were also given rules.',
  ],
  history: [
    'Kneel. This throne is made of books you did not open.',
    'You ruled for eleven minutes. They still speak of the drool.',
    'These statues were students. They only rested their eyes.',
    'All of this was chalk once. So were you.',
    'The empire fell at 8:14 AM. You were present, technically.',
    'History repeats itself, because nobody was listening.',
    'Your crown is a tiffin lid. Wear it with pride.',
    'The coin has two sides. Both of them are me.',
    'We buried the syllabus here. Sometimes it moves.',
  ],
  biology: [
    'The dolphin has one eye open. It is taking attendance.',
    'That is not coral. Somebody slept on that.',
    'Those lights are your thoughts. Yes. Only those.',
    'Breathe normally. You are not underwater. You are underprepared.',
    'Half your brain is here. The other half is failing my class.',
    'The blanket goes down forever. Do not kick.',
    'Your mother is calling. She is also a jellyfish.',
    'Adenosine says hello. It has been waiting all night.',
    'Something large is asleep here. Please do not be its alarm.',
  ],
  astronomy: [
    'I have been a constellation this whole time. Sit up straight.',
    'In space, no one can hear you say present, sir.',
    'The Sun is very old, very red, and still on time.',
    'Do not step on the stars. They are being marked.',
    'The light from your last good idea has not arrived yet.',
    'That paper plane left your hand in third standard.',
    'You are made of dead stars. Act like it.',
    'The lake is not deep. It is only showing you the top of you.',
    'A day here is longer than your degree.',
  ],
};

/** Something the professor's voice says inside the dream. `n` can be any number. */
export function dreamLine(theme: LectureId, n: number): string {
  const l = LINES[theme];
  return l[((Math.floor(n) % l.length) + l.length) % l.length];
}
