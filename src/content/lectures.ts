import type { Lecture } from '../contracts';

/** The professor's words. `line` is spoken, `note` is what your hand writes down. */
export const LECTURES: Lecture[] = [
  {
    id: 'physics', day: 1, dayName: 'Monday', title: 'Physics: Falling', twist: 'none',
    twistName: 'First lecture', twistHint: 'Lift an eyelid. Let it go before it cramps. Lift it again.',
    facts: [
      { id: 'phy1', dur: 9, line: 'Gravity pulls everything down at nine point eight metres per second squared. Including your head, I see.', note: 'g = 9.8 m/s²', question: 'What is the acceleration due to gravity?', answers: ['9.8 metres per second squared', '9.8', '9.81', 'nine point eight', '10 m/s2'] },
      { id: 'phy2', dur: 9, line: 'Without air, a feather and a hammer land together. An astronaut tested this on the Moon.', note: 'No air: feather + hammer land together (Moon!)', question: 'On the Moon, which lands first: a feather or a hammer?', answers: ['They land at the same time', 'both together', 'same time', 'neither, together', 'both'] },
      { id: 'phy3', dur: 9, line: 'Weight is a force. Mass is not. Your mass is the same on the Moon. Your weight is one sixth.', note: 'Moon: mass same, weight = 1/6', question: 'What happens to your weight on the Moon?', answers: ['It becomes one sixth', 'one sixth', '1/6', 'six times less', 'it decreases'] },
      { id: 'phy4', dur: 9, line: 'A falling body with air pushing back stops speeding up. We call this terminal velocity.', note: 'Air drag = weight → terminal velocity', question: 'What do we call the steady top speed of a falling body?', answers: ['Terminal velocity', 'terminal speed'] },
      { id: 'phy5', dur: 9, line: 'Orbit is only falling, and missing the ground. The space station is falling right now.', note: 'Orbit = falling and missing the ground', question: 'Why does the space station stay up?', answers: ['It is falling around the Earth and keeps missing the ground', 'it is falling', 'orbit is falling and missing', 'free fall', 'falling sideways fast'] },
      { id: 'phy6', dur: 9, line: 'Galileo rolled balls down ramps, because falling was too quick for his clocks.', note: 'Galileo used ramps: falling too fast to time', question: 'Why did Galileo use ramps?', answers: ['Falling was too fast to time', 'to slow it down', 'his clocks were too slow', 'falling was too quick to measure'] },
    ],
  },
  {
    id: 'history', day: 2, dayName: 'Tuesday', title: 'History: Bad Kings', twist: 'warmFan',
    twistName: 'Warm room', twistHint: 'The fan is humming. Your eyelids are heavier today.',
    facts: [
      { id: 'his1', dur: 9, line: 'In 1325, Muhammad bin Tughlaq became Sultan of Delhi. He had many ideas. That was the problem.', note: '1325: M. bin Tughlaq, Sultan of Delhi', question: 'Who became Sultan of Delhi in 1325?', answers: ['Muhammad bin Tughlaq', 'tughlaq', 'mohammad bin tughluq'] },
      { id: 'his2', dur: 9, line: 'He moved his capital from Delhi to Daulatabad, over a thousand kilometres away. Then he moved it back.', note: 'Capital: Delhi → Daulatabad → Delhi', question: 'Where did he move the capital?', answers: ['Daulatabad', 'devagiri', 'to daulatabad and back to delhi'] },
      { id: 'his3', dur: 9, line: 'He made coins of brass and copper and said they were worth silver. So people made their own at home.', note: 'Token brass/copper coins → everyone forged them', question: 'What went wrong with his new coins?', answers: ['People forged them at home', 'everyone made fake coins', 'they were forged', 'counterfeit', 'fake coins'] },
      { id: 'his4', dur: 9, line: 'The traveller Ibn Battuta worked for him as a judge, and was afraid of him every day.', note: 'Ibn Battuta = his judge (terrified)', question: 'Which famous traveller worked as his judge?', answers: ['Ibn Battuta', 'battuta'] },
      { id: 'his5', dur: 9, line: 'He raised taxes on the Doab during a famine. Farmers burned their crops and left.', note: 'Doab tax + famine → farmers left', question: 'Why did farmers in the Doab leave?', answers: ['He raised taxes during a famine', 'high taxes', 'taxes and famine', 'tax increase'] },
      { id: 'his6', dur: 9, line: 'When he died, one historian wrote that the king was free of his people, and the people of their king.', note: 'Death: king free of people, people free of king', question: 'What did the historian say when he died?', answers: ['The king was free of his people and the people were free of their king', 'people were free of the king', 'both were free of each other', 'freed'] },
    ],
  },
  {
    id: 'biology', day: 3, dayName: 'Wednesday', title: 'Biology: Sleep', twist: 'frontBench',
    twistName: 'Front bench', twistHint: 'He moved you to the front. He can see your eyelashes.',
    facts: [
      { id: 'bio1', dur: 9, line: 'Today: sleep. A chemical called adenosine builds up all day, and it makes you sleepy.', note: 'Adenosine builds up → sleepy', question: 'Which chemical builds up and makes you sleepy?', answers: ['Adenosine'] },
      { id: 'bio2', dur: 9, line: 'Coffee does not give you energy. Caffeine only blocks the adenosine. The tiredness is still waiting.', note: 'Caffeine only BLOCKS adenosine', question: 'What does caffeine actually do?', answers: ['It blocks adenosine', 'blocks the sleepy chemical', 'blocks adenosine receptors', 'hides tiredness'] },
      { id: 'bio3', dur: 9, line: 'Dolphins sleep with one half of the brain at a time, and one eye open. Do not get ideas.', note: 'Dolphins: half-brain sleep, one eye open', question: 'How do dolphins sleep?', answers: ['Half the brain at a time with one eye open', 'one eye open', 'half asleep', 'half their brain'] },
      { id: 'bio4', dur: 9, line: 'You dream most in a stage called R E M sleep. Your eyes move, but your body is switched off.', note: 'Most dreams = REM. Eyes move, body off', question: 'In which stage do you dream most?', answers: ['REM sleep', 'rem', 'rapid eye movement'] },
      { id: 'bio5', dur: 9, line: 'While you sleep, your brain replays the day and files it as memory. Studying all night skips this step.', note: 'Sleep files memories. All-nighter skips it', question: 'Why is studying all night a bad plan?', answers: ['Sleep is when the brain stores memories', 'you skip storing memory', 'memory is filed during sleep', 'you forget it'] },
      { id: 'bio6', dur: 9, line: 'People your age need eight hours or so. I can see that nobody in this room has met this number.', note: 'Our age: ~8 hours', question: 'How many hours of sleep do you need?', answers: ['About eight', '8', 'eight hours', '7 to 9', '8 hours'] },
    ],
  },
  {
    id: 'astronomy', day: 4, dayName: 'Thursday', title: 'Astronomy: The Dark', twist: 'projector',
    twistName: 'Lights off', twistHint: 'He has turned on the projector. It is dark and warm and terrible.',
    facts: [
      { id: 'ast1', dur: 9, line: 'Lights off, please. Sunlight takes about eight minutes to reach us. It is older than your last nap.', note: 'Sunlight: ~8 min to Earth', question: 'How long does sunlight take to reach Earth?', answers: ['About eight minutes', '8 minutes', '8', 'eight'] },
      { id: 'ast2', dur: 9, line: 'A day on Venus is longer than its year. It turns very slowly, like some of you.', note: 'Venus: day > year', question: 'What is strange about a day on Venus?', answers: ['It is longer than its year', 'longer than a year', 'day longer than year'] },
      { id: 'ast3', dur: 9, line: 'A neutron star is so dense that one teaspoon would weigh about a billion tonnes.', note: 'Neutron star: 1 tsp ≈ a billion tonnes', question: 'What is so dense that a teaspoon weighs a billion tonnes?', answers: ['A neutron star', 'neutron star'] },
      { id: 'ast4', dur: 9, line: 'Space is silent, because sound needs something to travel through. Lucky space.', note: 'Space silent: sound needs a medium', question: 'Why is space silent?', answers: ['Sound needs a medium to travel through', 'no air', 'no medium', 'vacuum', 'nothing to carry sound'] },
      { id: 'ast5', dur: 9, line: 'The atoms in your bones were made inside stars that exploded. You are what they left behind.', note: 'Our atoms: made in exploded stars', question: 'Where were the atoms in your bones made?', answers: ['Inside stars', 'in stars that exploded', 'supernova', 'stars', 'dead stars'] },
      { id: 'ast6', dur: 9, line: 'In about five billion years the Sun will become a red giant. You may still have no attendance.', note: 'Sun → red giant in ~5 billion yrs', question: 'What will the Sun become?', answers: ['A red giant', 'red giant'] },
    ],
  },
];

export const lectureForDay = (day: number): Lecture => LECTURES[Math.max(0, Math.min(3, day - 1))];
export const allFacts = () => LECTURES.flatMap((l) => l.facts.map((fact) => ({ fact, lecture: l.id })));
