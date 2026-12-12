# Tidebound Vault

[![bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Nadanese93/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Nadanese93/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A top-down maze escape for the browser. You are a young diver slipping
through a five-chamber coastal vault before the tide takes it. Every
chamber is a procedurally generated maze, bigger and darker than the last —
from dawn shallows to a storm-lit lighthouse.

## How to play

- **Goal:** collect every **Pearl Key** in the chamber (2–3, hidden in dead
  ends) to unchain the **EXIT** lighthouse gate, then swim out.
- **Move:** WASD / arrow keys, or click any floor cell to pathfind there.
- **Tide:** the TIDE gauge rises and falls on a cycle. Low blue corridors
  turn to shallows, then flood completely and block your route — if the
  water catches you standing in one, it sweeps you to high ground (+10s).
  Plan around the flood line, or wait it out.
- **Valves:** stand beside a red valve wheel and press **E** (or click it).
  Turning a valve raises a plank bridge over a low corridor but shuts its
  floodgate; turning it back opens the gate and drops the bridge. Routes
  are yours to rewire.
- **Hazards:** guard crabs patrol from chamber 2 (a pinch sends you back to
  the entrance, +10s), currents shove you one cell onward, and wading the
  shallows drains your AIR — grab bubbles to refill.
- **Score:** the run is timed (**TIME**) and counted (**MOVES**), your map
  fills in as you explore (**MAP %**), and each chamber awards 1–3 stars
  against its par time. Finish all five chambers for the final tally.
- **Keys:** P pause, R restart chamber (+15s), M mute. All sound is
  synthesised with WebAudio; there are no external assets.

## Run it

```sh
node serve.ts
# then open http://localhost:8080/
```

Deterministic screenshot scenes (real autopilot simulation, fixed seed):
`?shot=cover&seed=1`, `?shot=title&seed=1`, `?shot=deep&seed=1`,
`?shot=win&seed=1` — see `shots.json`.

## Layout

- `game/index.html` — page shell; `game/src/` — one job per file
  (`config`, `random`, `maze-gen`, `player`, `input`, `audio`, `render`,
  `hud`, `shots`, `main`).
- `main.ts` — builds the submission output (game + screenshots + dossier).
- `serve.ts` — local static server (Node standard library only).

MIT licensed — see `LICENSE`.
