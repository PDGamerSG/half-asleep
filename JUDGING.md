# Judge guide

Play at [halfdead.pallabdas.me](https://halfdead.pallabdas.me/). No account, no install.

## Two minutes

1. Open **level 3, Warm room**. Hold **Q** and **P**, then let one go. That eye starts dreaming.
2. When the professor calls on you, type a confident lie. The verdict card says who judged it.
3. Open **level 2, Overslept**. Hold **Space**, let go to hop, and use the arrow keys to stay upright.

## Where the proof is

| Area | What to look at | What you should see |
| --- | --- | --- |
| Does it work | The live link above | All eight levels open. Nothing to install |
| Automated tests | `npm install`, then `npm test` | Every test passes. One measurement is skipped |
| Whole game played by a bot | `npm run dev -- --port 5190`, then `node tools/playtest/run.mjs http://localhost:5190 phone` | A line that starts with `PASS` |
| AI execution | `api/professor.ts`, `src/ai` | Claude first, then an on-device model, then rules |
| AI measured | "Checks" in [README.md](README.md) | 91 of 93 right answers accepted, 72 of 72 wrong ones refused |
| Craft | `src/core/compositor.ts` | Class and dream drawn in one frame and joined by an eyelid shader |
