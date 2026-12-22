# Half-Asleep

**It is 8 AM. You slept two hours. Hold your own eyelids open.**

Play: **https://half-asleep.vercel.app** (desktop with a keyboard is best; phones work too)

![Half-Asleep: one eye in a dream, one eye in an 8 AM classroom](public/og.jpg)

## The problem

I stay up too late, fall asleep in 8 AM lectures, and then bluff when the professor calls on me. Half-Asleep is that week as a game. The way to win it is the way it works in real life: go to bed.

## The twist: each eye sees a different world

An open eye sees the classroom. A closed eye sees a dream. The screen splits down the bridge of your nose, so with one eyelid up you are in both places at once.

- **Q and P** hold up your left and right eyelid. Fingers cramp, so take turns.
- **Rest one eye while he writes on the board.** Open it when he turns round. That is the whole job.
- **W and O** balance your head, from Wednesday on. It wants the desk.
- **Space** slaps you awake. Everyone hears it.
- **Both eyes shut** and you are asleep: steer through the dream, catch three lost pages of your notes, and the door unlocks. Every page you catch repairs a line you missed.
- **Thrown out?** You wash your face and race back down the corridor against three other late students, on one leg, because the other one is still asleep. Hold **Space** to bend your knee, let go to hop, and use the **arrow keys** to stay upright. The first two get in. Chai wakes the sleeping leg for two seconds. **B** asks for the washroom pass before he throws you out.
- **Did you really wake up?** Sometimes the classroom you wake in is wrong. The professor has six fingers, or everybody is facing you. Click what is wrong, or sink deeper.
- **He sees the eye on his side.** If he stands on your left, keep the left one open. (On Monday any open eye will do.)

## One week, eight levels

| Level | Day | You have to |
|---|---|---|
| 1. First lecture | Monday, physics | Stay awake. A short lesson, then your eyelids are your problem |
| 2. Overslept | Tuesday, 7:58 AM | Hop to Room 8 on one leg. The other is still asleep. The first two are on time |
| 3. Warm room | Tuesday, history | Keep open the eye on his side of the room |
| 4. Deep sleep | Tuesday night | Catch five lost notes and get out of the dream before the alarm |
| 5. Front bench | Wednesday, biology | Hold your head up as well |
| 6. Late again | Thursday, 7:59 AM | Beat faster hoppers |
| 7. Lights off | Thursday, astronomy | Survive the dark with the projector on |
| 8. Surprise exam | Friday | Read your own notes. It is an open book, and you wrote it |

Every level is open from the start, and each gives up to three stars. If you are late in level 2 or 6, he is already watching you when the lecture starts.

Between days you spend the night on your phone: sleep, reels or the assignment. Sleep makes your eyelids lighter and the race easier. Reels make you a better bluffer. The assignment gives you marks.

What you hear is written in your notebook. What you miss turns into a scribble. **Friday's exam is built mostly from the lines you slept through.** There are five endings.

## What the AI does

The professor stops the lecture and asks you a question. Pick one of three answers, or type anything. The AI decides if you know it, half know it, or are bluffing well enough to get away with it. Your bluffs are remembered and can come back in the exam.

| Layer | Model | Where it runs | When |
|---|---|---|---|
| Meaning | `all-MiniLM-L6-v2` sentence embeddings, through Transformers.js | In your browser, on WebGPU or WASM | Every answer |
| Rules | Written by hand: numbers, negations, near misses, prompt injection | In your browser | Every answer |
| Judge and wit | `claude-haiku-5-5` through the Claude API | On our server, never in the browser | When the server has a key. If it is slow or down, the layers above answer |
| Real eyelids | MediaPipe Face Landmarker | In your browser. Video never leaves the device | Only when you turn on the webcam in Settings |
| Professor's voice | Sarvam AI, Bulbul v4 Flash, Indian English | Lectures are recorded before release by `tools/audio/sarvam_voice.py`. Replies are spoken live by our server | Lectures always. Replies when the server has a Sarvam key |

The game is complete without a server key or a network connection to a model. The verdict card always says which layer judged you.

The models in your browser are open weights and free. The live judge uses the paid Claude API and the voice uses the paid Sarvam API, both with limits per day.

## Scoring

- **Heard:** each lecture line counts for the share of it you were awake for.
- **Exam:** five questions, five marks each, plus a small bonus for each assignment block.
- **Suspicion:** rises when he looks at you and the eye he can see is shut, when you slap yourself in front of him, or when a bluff fails. At 100% you are thrown out, and you race back or take the absence.
- **Ending:** depends on the exam, hours slept, bluffs believed, and times thrown out.

## How it was checked

- More than 100 unit tests cover the lecture simulation, the exam builder, the answer judge, the API route and the audio.
- The judge was measured on 245 labelled answers. With the model it accepts 91 of 93 right answers, refuses 72 of 72 plainly wrong ones, and refuses 78 of 80 near misses. On 49 more answers that were not used for tuning, it accepted 22 of 25 right ones and refused 24 of 24 wrong ones.
- `tools/playtest` drives the real game in Chromium with the same keys and buttons a person uses, from Monday to the ending, and fails on any console error. It has runs for a phone, for no access to any AI service, and for a player who never opens an eye.

## Run it

```bash
npm install
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

To let Claude judge the answers, set `ANTHROPIC_API_KEY` on the server. To hear his replies aloud, also set `SARVAM_API_KEY`. Never commit a key. `.env.example` lists the optional settings.

To serve the game and its API from one Node server, as [`render.yaml`](render.yaml) does:

```bash
npm run build && npm run build:server && npm start
```

To play the game with the bot, start the dev server on port 5190 and run:

```bash
node tools/playtest/run.mjs http://localhost:5190
```

## How it is built

Three.js, TypeScript and Vite. No game engine and no UI framework.

- `src/core/sim.ts` is the whole lecture as plain, deterministic code with no rendering. The tests and the bot use it.
- `src/core/compositor.ts` draws the classroom and the dream to separate targets and joins them with one shader: eyelids, drowsy defocus, and the seam.
- `src/classroom` and `src/characters` load models made in Blender by the scripts in `tools/`. The room light is baked.
- `src/race` is the corridor race: `rules.ts` is the whole race with no rendering, the rest draws it.
- `src/dream` builds the four dream worlds in code.
- `src/audio` makes the music and effects in the browser.
- `src/ai` holds the judge and the webcam eyelids.

## Known limits

- Without a server key the professor's replies come from a written set, chosen by the verdict.
- On the question about Galileo's ramps, the on-device judge accepts two wrong answers that we know of.
- The webcam mode needs decent light and one face in view. Glasses with strong reflections confuse it.
- The first AI verdict can take a second longer while the 23 MB model loads. Until then the rules judge alone.
