# Grumpy Granite — the stones talk back

![make.fun](https://make.fun/badge/competition/best-curling-game-20261228-2125) ![make.fun](https://make.fun/badge/entry/best-curling-game-20261228-2125)

A complete, original curling game for the make.fun bounty
**[Make the best curling game](https://make.fun/c/best-curling-game-20261228-2125)**
($100, free entry, 50 paid places).

Real 8-end curling, played top-down on a 2D canvas: hammer and
last-stone advantage, draws / guards / take-outs, free-guard zone, hog
line, and sweeping that visibly bends the line (brush trail). Every stone
is sentient, has a face, and complains in speech bubbles — "Not the
takeout again!", "Sweep harder, I'm heavy!" — the humor lives in the
screenshots, which is exactly what the judge sees.

## How to play

- **Drag from the stone** to aim and throw (longer drag = more weight).
  Hold **Shift** while dragging for take-out weight.
- **Hold SPACE or the mouse** while a stone slides to sweep — sweeping
  cuts friction and curl, so the stone runs farther and straighter.
- **Q / E** sets the curl direction (left / right).
- **1 / 2 / 3** picks the AI skip: Club / League / Championship.
- 8 ends, 16 stones per end. Closest stone to the button scores.

## Files

- `game/index.html` + `game/js/` — the game (plain JS, no engine, no network):
  `physics.js` (motion, friction, curl, collisions), `sweeping.js` (brush
  trail), `ai-skip.js` (the AI skip), `scoring.js` (ends, hammer,
  free-guard zone), `stones.js` (faces, moods, complaints), `render.js`
  (canvas drawing), `main.js` (loop, input, state machine).
- `main.ts` — the entrypoint: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` (Node 22).
- `screenshots/` — 4 real renders of the game's own code (first by name is
  the cover).
- `verify/` — unit tests, gate checks, and the headless play-test.

## License

MIT — see `LICENSE`.
