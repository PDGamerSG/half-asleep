# Halfdead

Live link: [halfdead.pallabdas.me](https://halfdead.pallabdas.me/)

<p align="center">
  <img src="public/og.jpg" width="760"
       alt="Halfdead: the left eye sees a purple dream with floating chairs, the right eye sees an 8 AM classroom">
</p>

**It is 8 AM. You slept two hours. Hold your own eyelids open.** Halfdead is a browser game for anyone who has fallen asleep in an early lecture and then bluffed when the professor called on them. Q and P are your eyelids. An open eye sees the class, a closed eye sees a dream, and the way to win is the way it works in real life: go to bed.

This repository holds the whole game: the 3D classroom and dream worlds, the answer judge that runs in the browser, the small server that lets Claude play the professor, and the tests. It is free to play, with no account and no install. A desktop with a keyboard is best; phones work too.

## Features

| Feature | What it does |
| --- | --- |
| Two eyes, two worlds | The screen splits down the bridge of your nose: class in the open eye, dream in the closed one |
| Eight levels | One week of lectures, races and an exam. All open from the start, up to three stars each |
| An AI professor | He stops the lecture and asks what you missed. Type anything; Claude decides if you know it or are bluffing |
| Dreams you can walk through | Fall asleep, catch your lost notes and find the door |
| A one-leg race | Thrown out or late, you hop back to class, because the other leg is still asleep |
| An exam made from your week | Friday's paper is built mostly from the lines you slept through |
| Webcam eyelids | Optional: use your real eyelids. Video never leaves your device |
| Works without the server | If the AI server is down, a model in your browser marks the answer |

## How it works

The game runs in your browser. Only a typed answer goes to our server, which asks Claude to judge it.

```mermaid
flowchart TB
  player["Player<br/>keyboard, touch or webcam"]
  subgraph browser["Browser, served by Vercel"]
    direction LR
    game["Game loop and levels<br/>src/core/game.ts"]
    sim["Lecture rules<br/>src/core/sim.ts"]
    draw["Class and dream in one frame<br/>src/core/compositor.ts"]
    judge["Answer judge<br/>src/ai"]
    local["On-device model and rules<br/>MiniLM, src/ai/rules.ts"]
  end
  api["Professor server on Render<br/>server/index.ts, api/professor.ts"]
  claude["Claude API<br/>claude-haiku-5-5"]
  sarvam["Sarvam AI<br/>Bulbul v4 Flash voice"]

  player --> game
  game --> sim
  game --> draw
  game --> judge
  judge --> api
  judge --> local
  api --> claude
  api --> sarvam
```

`sim.ts` decides how sleepy you are and who has seen you. `compositor.ts` draws both worlds and joins them with an eyelid shader. When the professor asks a question, the judge sends your answer to the server, Claude returns a verdict and a reply, and Sarvam speaks it. If that fails or is slow, the model in your browser answers. The verdict card always says which one judged you. More diagrams are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Screenshots

Taken in the real game at 1500 × 1000.

<p align="center">
  <img src="docs/media/gallery/2-one-eye-open.jpg" width="860"
       alt="Left eye closed on a red desert dream, right eye open on the history lecture, with eyelid keys and a notebook">
  <br><em>Level 3. One eye in the lecture, one eye in the dream.</em>
</p>

| | |
| --- | --- |
| <img src="docs/media/gallery/1-home.jpg" alt="The home page with the Halfdead logo and all eight levels"> | <img src="docs/media/gallery/4-verdict.jpg" alt="The professor stamps an answer as caught, judged live by the AI professor"> |
| Every level is open from the start | A bluff, judged live by Claude |
| <img src="docs/media/gallery/5-dream.jpg" alt="Inside a dream, following a paper plane to a lost note"> | <img src="docs/media/gallery/7-timber.jpg" alt="The student has fallen over in the corridor during the one-leg race"> |
| Deep sleep: find your notes before the alarm | The one-leg race, going badly |

## How to play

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

## Tech stack

| Component | Purpose | License |
| --- | --- | --- |
| three.js 0.188 | 3D rendering | MIT |
| TypeScript 7, Vite 8 | Language and build | Apache-2.0, MIT |
| Transformers.js 4 | Runs the answer model in the browser | Apache-2.0 |
| MediaPipe Tasks Vision | Webcam eyelids | Apache-2.0 |
| Anthropic SDK | Calls Claude from the server | Apache-2.0 |
| Sarvam AI, Bulbul v4 Flash | The professor's voice | Paid API |
| Vitest, Playwright | Tests and the automated player | MIT, Apache-2.0 |
| Bagel Fat One, Familjen Grotesk, Kalam, VT323 | Fonts | OFL-1.1 |

There is no game engine and no UI framework.

## Quick start

You need Node.js 24 or newer.

```bash
npm install
npm run dev
```

The game is complete without any key. To let Claude judge the answers, set `ANTHROPIC_API_KEY` on the server. To hear his replies aloud, also set `SARVAM_API_KEY`. Never commit a key. [`.env.example`](.env.example) lists every setting.

### Checks

```bash
npm test
npm run build
```

To watch a bot play the real game, start the dev server on port 5190 and run:

```bash
node tools/playtest/run.mjs http://localhost:5190
```

- More than 100 unit tests cover the lecture simulation, the exam builder, the answer judge, the API route and the audio.
- The judge was measured on 245 labelled answers. With the model it accepts 91 of 93 right answers, refuses 72 of 72 plainly wrong ones, and refuses 78 of 80 near misses. On 49 more answers that were not used for tuning, it accepted 22 of 25 right ones and refused 24 of 24 wrong ones.
- `tools/playtest` drives the real game in Chromium with the same keys and buttons a person uses, from Monday to the ending, and fails on any console error. It has runs for a phone, for no access to any AI service, and for a player who never opens an eye.

### Deploy

Vercel serves the game with the settings in [`vercel.json`](vercel.json). Render runs the professor server from [`render.yaml`](render.yaml). One Node server can also do both:

```bash
npm run build && npm run build:server && npm start
```

## Repository map

| Path | What it holds |
| --- | --- |
| `src/core` | The game loop, the lecture rules (`sim.ts`, no rendering), and the shader that joins both eyes |
| `src/classroom`, `src/characters` | The room and the people, loaded from models made in Blender. The room light is baked |
| `src/dream` | Four dream worlds built in code |
| `src/race` | The one-leg race. `rules.ts` is the whole race with no rendering |
| `src/ai` | The answer judge and the webcam eyelids |
| `src/audio` | Music and effects made in the browser |
| `src/content` | Lectures, questions and levels |
| `src/ui` | Home page, notebook, phone, exam and endings |
| `api`, `server` | The professor's server |
| `tests`, `tools/playtest` | Unit tests and the automated player |
| `tools/audio`, `tools/classroom`, `tools/characters` | Scripts that made the voice and the models |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): the parts, one question step by step, and the deployment
- [Art direction](docs/ART_DIRECTION.md): colours, type and tone
- [Judge guide](JUDGING.md): what to try in two minutes, and where the proof is
- [Submission text](docs/SUBMISSION.md): the Devpost description and the video script

## Known limits

- Without a server key the professor's replies come from a written set, chosen by the verdict.
- On the question about Galileo's ramps, the on-device judge accepts two wrong answers that we know of.
- The webcam mode needs decent light and one face in view. Glasses with strong reflections confuse it.
- The first AI verdict can take a second longer while the 23 MB model loads. Until then the rules judge alone.

## License

No license has been chosen yet, so the code is public to read but not licensed for reuse. The libraries and fonts keep the licenses in the table above.
