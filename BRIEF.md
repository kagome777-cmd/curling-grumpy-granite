# BRIEF — Grumpy Granite (HUMOROUS curling variation)

**One line:** real 8-end curling, but every stone is sentient, has a face, and complains out loud.

## What is built
- A complete, playable curling game (canvas 2D, plain JS, no engine, no network) in
  `game/` with `index.html` + one-job modules: `physics.js`, `sweeping.js`,
  `ai-skip.js`, `scoring.js`, `stones.js`, `render.js`, `main.js`.
- Full rules: 8 ends, hammer + last-stone advantage, draws/guards/take-outs,
  free-guard zone (first 4 stones), hog line, scoring by closeness to the button.
- Sweeping (hold SPACE / mouse) visibly bends the line: brush trail + reduced
  curl, extended slide.
- AI skip with 3 difficulties (Club / League / Championship).
- Grumpy stones: faces + moods + speech bubbles ("Not the takeout again!",
  "Sweep harder, I'm heavy!") — the humor lives in the screenshots.
- HUD with large END / HAMMER / SCORE readable at 768×480.
- `main.ts` (Node 22) at repo root copies game/ + screenshots/ to /output and
  writes dossier.json via vendor/makefun-game.ts. 4 screenshots 1280x900,
  first by name is the cover.

## How it is tested
- `node verify/physics.test.mjs` — physics/scoring/FGZ unit tests, exit 0.
- `node verify/gate.py` — screenshots dims/sizes, dossier size, main.ts
  determinism (two runs byte-identical), no network refs, exit 0.
- `node verify/playtest.mjs` — headless Chrome CDP: loads the game, plays real
  throws via mouse, asserts no console errors, state advances, takes the 4
  screenshots.
- Must-not-break: each check proven to fail on a planted bug first, then pass.

## What "done" means
- Repo kagome777-cmd/curling-grumpy-granite pushed (created after opening).
- Audit Layer 1 (internal, harsh) 10/10 AND Layer 2 (independent judge
  subagent) 10/10 — internal defects separated from relative position vs the
  field (title, scale, first screenshot).
- Evidence ledger `verify/ledger.tsv`: no claim without evidence.
- Ready for bundle/check/submit (submit itself is a separate agent's job).
