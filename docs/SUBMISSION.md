# Devpost copy

**Project name:** Halfdead

**Elevator pitch (under 200 characters):**
It is 8 AM. You slept two hours. Hold your own eyelids open: one eye sees the lecture, the closed one sees a dream. Eight levels of one very bad week.

**Two sentences:**
I keep falling asleep in 8 AM lectures because I stay up too late, and then I bluff when the professor calls on me. Halfdead makes you hold up each eyelid by hand, shows a dream in whichever eye closes, and turns every line you miss into an exam question, so the way to win is the way it works in real life: go to bed.

**Links**
- Play: https://halfdead.pallabdas.me
- Code: https://github.com/PDGamerSG/halfdead

**Thumbnail:** `docs/media/thumbnail.jpg` (3:2)
**Gallery:** the seven pictures in `docs/media/gallery`, in number order

## Description

### What it does
Halfdead is one week of 8 AM lectures in eight levels, all open from the start. Q and P are your eyelids. An open eye sees the classroom, a closed eye sees a dream, and the screen splits down the bridge of your nose. Rest an eye while the professor writes. Open it when he turns round.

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
| Show on screen | Say |
|---|---|
| Level 3, both eyes open, then one closes | "Good morning. This is my 8 AM lecture. And this is me in it." |
| Night phone: Reels, four times | "Last night, I could sleep. I chose reels. Four times." |
| Home page | "So I made Halfdead. A game where you hold your own eyelids open." |
| Level 3: hold Q, then P | "Q is my left eye. P is my right eye. Close one, and that half of my brain starts dreaming." |
| Space: slap | "If I get too sleepy, I slap myself. This is called self study." |
| Level 4: notes and the door | "Both eyes shut? Then I walk through my own dream, find my lost notes, and get out before the alarm." |
| Level 2: hop, then fall over | "Get thrown out, and I race back to class on one leg. The other leg is still asleep." |
| Level 3: he asks, type a bluff, verdict | "Then the professor asks what I missed. I can type anything. Claude decides if that was knowledge, or only confidence." |
| Level 8: the exam | "And Friday's exam is built from the lines I slept through." |
| Home page with all levels | "Eight levels. All open. Free in your browser." |
| Logo and link | "There is one easy way to win this game. Go to bed. Halfdead. Attendance is compulsory." |
