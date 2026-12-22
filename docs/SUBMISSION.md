# Devpost copy

**Project name:** Half-Asleep

**Elevator pitch (under 200 characters):**
It is 8 AM. You slept two hours. Hold your own eyelids open: one eye sees the lecture, the closed one sees a dream. Eight levels of one very bad week.

**Two sentences:**
I keep falling asleep in 8 AM lectures because I stay up too late, and then I bluff when the professor calls on me. Half-Asleep makes you hold up each eyelid by hand, shows a dream in whichever eye closes, and turns every line you miss into an exam question, so the way to win is the way it works in real life: go to bed.

**Links**
- Play: https://half-asleep.vercel.app
- Code: https://github.com/PDGamerSG/half-asleep

**Thumbnail:** `docs/media/thumbnail.jpg` (3:2)
**Gallery:** the seven pictures in `docs/media/gallery`, in number order

## Description

### What it does
Half-Asleep is one week of 8 AM lectures in eight levels, all open from the start. Q and P are your eyelids. An open eye sees the classroom, a closed eye sees a dream, and the screen splits down the bridge of your nose. Rest an eye while the professor writes. Open it when he turns round.

Fall asleep and you walk through your own dream to find your lost notes and the door. Get thrown out and you race back from the washroom on one leg, because the other one is still asleep. On Friday there is an exam, built mostly from the lines you slept through.

### How the AI works
The professor asks what you missed, and you can type anything. Claude Haiku 5.5 reads the meaning, decides if it is right, a good bluff or nonsense, and answers in character. Sarvam's Bulbul voice speaks the reply. If the network fails, a small model in the browser marks the answer, and simple rules stand behind that, so the game never stops. The verdict card always says which one judged you.

We measured the on-device judge on 245 answers: it accepted 91 of 93 right ones, refused all 72 wrong ones and refused 78 of 80 near misses.

### How it is built
TypeScript, three.js and Vite, with two worlds drawn in every frame and joined by an eyelid shader. The music and sound effects are generated in the browser. An automated player finishes the whole week with the same keys a person uses, and that run fails on any console error.

### What was hard
Making a one-leg race that is funny to lose and still fair to win, and marking a bluff in a few seconds without breaking the joke.

### What is next
More subjects, and a professor who remembers last week's lies.

## Built with
typescript, three.js, webgl, glsl, vite, web-audio, claude, anthropic, sarvam-ai, transformers.js, mediapipe, node.js, playwright, vitest, vercel, render

## Video script, about 75 seconds
| Time | Show on screen | Say |
|---|---|---|
| 0-6 | Level 3, both eyes open, then let go of Q | "Good morning. This is my 8 AM lecture. And this is me in it." |
| 6-12 | Night phone: Reels, four times | "Last night I could sleep. I chose reels. Four times." |
| 12-22 | Hold Q, then P, one eye in the dream | "So now each eyelid is a key. Close one eye, and that half of my brain starts dreaming." |
| 22-26 | Space: slap | "This is called self study." |
| 26-34 | Level 4: notes and the door | "Both eyes shut? Catch your lost notes and find the door before the alarm." |
| 34-44 | Level 2: hop, then fall over | "Get thrown out, and you race back on one leg. The other one is still asleep." |
| 44-58 | Level 3: he asks, type a bluff, verdict | "Then he asks what I missed. I can type anything. Claude decides if it was knowledge or only confidence." |
| 58-66 | Level 8: exam from the scribbles | "Friday's exam is built from the lines I slept through." |
| 66-75 | Home page with all levels | "Eight levels, all open, in your browser. There is one easy way to win. Go to bed." |
