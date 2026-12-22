import type { Lecture } from '../contracts';

/** The professor's words. `line` is spoken, `note` is what your hand writes down, `wrong` are the tempting mistakes. */
export const LECTURES: Lecture[] = [
  {
    id: 'physics', day: 1, dayName: 'Monday', title: 'Physics: Falling', twist: 'none',
    twistName: 'First lecture', twistHint: 'Keep one eye open when he looks. Rest an eye when he does not.',
    facts: [
      { id: 'phy1', dur: 6, line: 'Gravity pulls everything down. Apples. Hammers. Your head, I see.', note: 'Gravity pulls everything down', question: 'What pulls everything down?', answers: ['Gravity', 'gravitational force', 'the pull of the earth', 'earth'], wrong: ['Monday', 'The floor. It is lonely'] },
      { id: 'phy2', dur: 7, line: 'On the Moon, a feather and a hammer land together. There is no air to stop the feather.', note: 'Moon: feather + hammer land together', question: 'On the Moon, which lands first: a feather or a hammer?', answers: ['They land at the same time', 'both together', 'same time', 'neither, together', 'both'], wrong: ['The hammer. It is angrier', 'The feather. It trained for this'] },
      { id: 'phy3', dur: 6, line: 'On the Moon you weigh one sixth. Your problems weigh the same.', note: 'Moon: weight = 1/6', question: 'What happens to your weight on the Moon?', answers: ['It becomes one sixth', 'one sixth', '1/6', 'six times less', 'it decreases', 'you weigh less'], wrong: ['It becomes six times more', 'It stays in the hostel'] },
      { id: 'phy4', dur: 7.5, line: 'A falling body stops speeding up when the air pushes back. We call this terminal velocity.', note: 'Top falling speed = terminal velocity', question: 'What do we call the steady top speed of a falling body?', answers: ['Terminal velocity', 'terminal speed'], wrong: ['Airport velocity', 'Falling, final version'] },
      { id: 'phy5', dur: 6, line: 'The space station is always falling. It just keeps missing the ground.', note: 'Orbit = falling and missing the ground', question: 'Why does the space station stay up?', answers: ['It is falling around the Earth and keeps missing the ground', 'it is falling', 'orbit is falling and missing', 'free fall', 'falling sideways fast'], wrong: ['A very long rope', 'Nobody told it to come down'] },
      { id: 'phy6', dur: 6.5, line: 'Galileo rolled balls down ramps, because falling was too quick for his clock.', note: 'Galileo used ramps: falling too fast to time', question: 'Why did Galileo use ramps?', answers: ['Falling was too fast to time', 'to slow it down', 'his clocks were too slow', 'falling was too quick to measure'], wrong: ['He liked skateboards', 'The lift was not working'] },
    ],
  },
  {
    id: 'history', day: 2, dayName: 'Tuesday', title: 'History: Big Decisions', twist: 'warmFan',
    twistName: 'Warm room', twistHint: 'Now he only sees the eye on his side of the room. Open that one.',
    facts: [
      { id: 'his1', dur: 10, line: 'In 1325, Muhammad bin Tughlaq became Sultan of Delhi. He had many ideas. That was the problem.', note: '1325: M. bin Tughlaq, Sultan of Delhi', question: 'Who became Sultan of Delhi in 1325?', answers: ['Muhammad bin Tughlaq', 'tughlaq', 'mohammad bin tughluq'], wrong: ['The previous Sultan, again', 'My landlord'] },
      { id: 'his2', dur: 5.5, line: 'He moved the capital from Delhi to Daulatabad. Then he moved it back.', note: 'Capital: Delhi → Daulatabad → Delhi', question: 'Where did he move the capital?', answers: ['Daulatabad', 'devagiri', 'to daulatabad and back to delhi'], wrong: ['Goa, for the weekend', 'Slightly to the left'] },
      { id: 'his3', dur: 8, line: 'He made cheap copper coins, and said they were worth silver. So people made their own at home.', note: 'Copper coins → everyone made fakes', question: 'What went wrong with his new coins?', answers: ['People forged them at home', 'everyone made fake coins', 'people made their own', 'they were forged', 'counterfeit', 'fake coins'], wrong: ['They were chocolate', 'They only landed on tails'] },
      { id: 'his4', dur: 6.5, line: 'Shah Jahan built the Taj Mahal for his wife. Most of you forget birthdays.', note: 'Taj Mahal: Shah Jahan, for his wife', question: 'Who built the Taj Mahal?', answers: ['Shah Jahan', 'shahjahan', 'emperor shah jahan'], wrong: ['Taj, for Mahal', 'A very tired contractor'] },
      { id: 'his5', dur: 6, line: 'Ashoka won a terrible war at Kalinga. Then he gave up war completely.', note: 'Ashoka: after Kalinga, no more war', question: 'What did Ashoka give up after Kalinga?', answers: ['War', 'fighting', 'violence', 'wars and violence', 'battles'], wrong: ['Sugar', 'The group chat'] },
      { id: 'his6', dur: 8.5, line: 'India became independent in 1947, at midnight. Nobody slept. For once, it was allowed.', note: 'Independence: 1947, midnight', question: 'In which year did India become independent?', answers: ['1947', 'nineteen forty seven', '15 august 1947'], wrong: ['1974. I am nearly right', 'Last Tuesday'] },
    ],
  },
  {
    id: 'biology', day: 3, dayName: 'Wednesday', title: 'Biology: Sleep', twist: 'frontBench',
    twistName: 'Front bench', twistHint: 'He moved you to the front. Your head gets heavy: tap W and O to balance it.',
    facts: [
      { id: 'bio1', dur: 6.5, line: 'A chemical called adenosine builds up all day. It makes you sleepy.', note: 'Adenosine builds up → sleepy', question: 'Which chemical builds up and makes you sleepy?', answers: ['Adenosine'], wrong: ['Attendance', 'Rice'] },
      { id: 'bio2', dur: 5.5, line: 'Coffee gives you no energy. Caffeine only blocks the adenosine.', note: 'Caffeine only BLOCKS adenosine', question: 'What does caffeine actually do?', answers: ['It blocks adenosine', 'blocks the sleepy chemical', 'blocks adenosine receptors', 'hides tiredness'], wrong: ['It bribes your eyelids', 'It gives you a personality'] },
      { id: 'bio3', dur: 6.5, line: 'Dolphins sleep with half a brain, and one eye open. Do not get ideas.', note: 'Dolphins: half-brain sleep, one eye open', question: 'How do dolphins sleep?', answers: ['Half the brain at a time with one eye open', 'one eye open', 'half asleep', 'half their brain'], wrong: ['In a hammock', 'Through the second lecture'] },
      { id: 'bio4', dur: 7.5, line: 'Your heart pumps blood all day and all night. It has better attendance than you.', note: 'Heart pumps blood. Never absent', question: 'Which organ pumps your blood?', answers: ['The heart', 'heart', 'my heart', 'hart'], wrong: ['The liver, on weekends', 'The canteen'] },
      { id: 'bio5', dur: 8.5, line: 'While you sleep, your brain files the day as memory. Studying all night skips this step.', note: 'Sleep files memories. All-nighter skips it', question: 'Why is studying all night a bad plan?', answers: ['Sleep is when the brain stores memories', 'you skip storing memory', 'memory is filed during sleep', 'you forget it'], wrong: ['The books get tired', 'Ghosts correct your notes'] },
      { id: 'bio6', dur: 6.5, line: 'You need about eight hours of sleep. Nobody in this room has met that number.', note: 'Sleep needed: ~8 hours', question: 'How many hours of sleep do you need?', answers: ['About eight', '8', 'eight hours', '7 to 9', '8 hours'], wrong: ['Two, plus attitude', 'Sleep is a rumour'] },
    ],
  },
  {
    id: 'astronomy', day: 4, dayName: 'Thursday', title: 'Astronomy: The Dark', twist: 'projector',
    twistName: 'Lights off', twistHint: 'He has turned on the projector. It is dark and warm and terrible.',
    facts: [
      { id: 'ast1', dur: 5.5, line: 'Lights off, please. Sunlight takes about eight minutes to reach us.', note: 'Sunlight: ~8 min to Earth', question: 'How long does sunlight take to reach Earth?', answers: ['About eight minutes', '8 minutes', '8', 'eight'], wrong: ['It is stuck in traffic', 'Three to five working days'] },
      { id: 'ast2', dur: 5.5, line: 'A day on Venus is longer than its year. Like this lecture.', note: 'Venus: day > year', question: 'What is strange about a day on Venus?', answers: ['It is longer than its year', 'longer than a year', 'day longer than year'], wrong: ['It is a public holiday', 'It has no Mondays'] },
      { id: 'ast3', dur: 5.5, line: 'The Sun is a star. It is simply the one that wakes you up.', note: 'The Sun = a star', question: 'What is the Sun?', answers: ['A star', 'star', 'the nearest star'], wrong: ['A very old bulb', 'A planet with anger'] },
      { id: 'ast4', dur: 6.5, line: 'Space is silent, because there is no air to carry the sound. Lucky space.', note: 'Space silent: no air to carry sound', question: 'Why is space silent?', answers: ['There is no air to carry sound', 'sound needs a medium', 'no air', 'no medium', 'vacuum', 'nothing to carry sound'], wrong: ['Everyone there is studying', 'The speakers are broken'] },
      { id: 'ast5', dur: 8, line: 'The atoms in your bones were made inside stars. You are what they left behind.', note: 'Our atoms: made inside stars', question: 'Where were the atoms in your bones made?', answers: ['Inside stars', 'in stars that exploded', 'supernova', 'stars', 'dead stars'], wrong: ['In the canteen', 'In a small factory'] },
      { id: 'ast6', dur: 5.5, line: 'Jupiter is the biggest planet. It also does nothing all day.', note: 'Biggest planet: Jupiter', question: 'Which is the biggest planet?', answers: ['Jupiter'], wrong: ['Earth, after lunch', 'The one from the film'] },
    ],
  },
];

export const lectureForDay = (day: number): Lecture => LECTURES[Math.max(0, Math.min(3, day - 1))];
export const allFacts = () => LECTURES.flatMap((l) => l.facts.map((fact) => ({ fact, lecture: l.id })));
