# Architecture

## The parts

```mermaid
flowchart LR
  main["Start<br/>src/main.ts"] --> game["Game loop<br/>src/core/game.ts"]
  game --> sim["Lecture rules<br/>src/core/sim.ts"]
  game --> comp["Eyelid shader<br/>src/core/compositor.ts"]
  game --> race["One-leg race<br/>src/race"]
  game --> ai["Answer judge<br/>src/ai"]
  game --> ui["Screens<br/>src/ui"]
  game --> audio["Sound<br/>src/audio"]
  game --> save["Saved week and stars<br/>src/core/save.ts"]
  comp --> room["Classroom<br/>src/classroom, src/characters"]
  comp --> dream["Dream worlds<br/>src/dream"]
```

Sources: `src/core/game.ts`, `src/contracts.ts`.

The rules of the lecture (`sim.ts`) and the race (`race/rules.ts`) have no rendering in them, so the tests can run them directly. Progress is kept in the browser's local storage. The server stores no accounts.

## One question, step by step

```mermaid
sequenceDiagram
  actor P as Player
  participant G as Game
  participant J as Judge in the browser
  participant S as Professor server
  participant C as Claude
  participant V as Sarvam voice
  G->>P: "You. Third bench. Stand up."
  P->>G: types an answer
  G->>J: answer and the lecture line
  J->>S: POST /api/professor
  S->>C: judge this answer
  C-->>S: verdict and reply
  S->>V: speak the reply
  V-->>S: audio
  S-->>J: verdict, reply, audio
  J-->>G: judgement
  G->>P: verdict card
  Note over J,S: If the server is slow or down, the on-device model and rules decide
```

Sources: `src/core/game.ts`, `src/ai`, `api/professor.ts`.

## Deployment

```mermaid
flowchart LR
  player["Browser"] --> vercel["Vercel<br/>halfdead.pallabdas.me"]
  player --> render["Render<br/>server/index.ts"]
  render --> claude["Claude API"]
  render --> sarvam["Sarvam API"]
```

Sources: `vercel.json`, `render.yaml`, `server/index.ts`.

The API keys live only in the Render settings. The server accepts cross-site requests only from the game's own addresses, and limits how many answers it judges per day (`api/professor.ts`).
