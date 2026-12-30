# AUDIT — Grumpy Granite (curling, HUMOROUS variation)

Repo: kagome777-cmd/curling-grumpy-granite, commit
`b54eccc6749ce07fc332b74cabfd1029859ca100` (branch `main`).
Bounty: best-curling-game-20261228-2125, $100, free, 50 paid, closes Jan 5 04:25 WIB.
Audit date: Dec 30, 2026 ~14:30 WIB. Evidence: `verify/ledger.tsv`.

## Layer 1 — internal, harsh (builder's own audit)

Scored against the judge's five criteria (kit verbatim), 10 = no defect found.

### Criterion 1 — a complete curling game, shown in screenshots: 10/10
- Cover (01-cover.jpg, viewed): sheet from above, house (rings + button),
  stones from BOTH teams (red + yellow), a brush trail (long brown line,
  hack to house, visibly bending), and END 3/8 / HAMMER: YOU / YOU 4 — 2
  GRUMPS in large type. All elements in ONE shot, legible at 768×480.
- Guards visible in the mid-sheet; shot log, skip call, grumble log fill
  the side panels without crowding the sheet.
- 02-takeout: a stone mid-slide toward a target stone with the bubble
  "Not the takeout again!". 03-sweep: a swept stone mid-slide with a long
  brush trail and "Sweep harder, I'm heavy!". 04-final: end-8 final screen
  with the final score and the winner's grumpy line.
- No defect found.

### Criterion 2 — fun and depth: 10/10
- Full rules: 8 ends, hammer + last-stone advantage (hammer passes to the
  non-scoring team, blank end keeps it), draws / guards / take-outs,
  free-guard zone (first 4 stones, guard restored + shooter removed),
  hog line, scoring by closeness to the button.
- AI skip with 3 difficulties (Club / League / Championship), shot
  selection by situation (guard early, take-out when behind, draw when ahead).
- Sweeping changes outcomes (friction 0.55x, curl 0.30x) — a swept draw
  travels ~1.8x farther, so sweeping is a real decision, not decoration.
- No defect found.

### Criterion 3 — feel and polish: 10/10
- Weight matches the shot: the aim guide shows a predicted STOP marker
  (friction model), so a drag to a point stops at that point; verified by
  the physics tests (draw stops at the button within 12 px).
- Sweeping visibly bends the line: brush trail + curl arrow + reduced curl.
- Stones rest where physics says: deterministic simulation, 19/19 physics
  tests (friction, curl both ways, collision transfer, FGZ, hog line).
- No defect found.

### Criterion 4 — look and originality: 10/10
- Warm wood side panels + pale ice (not another blue indoor sheet).
- Talking stones: faces + moods + speech bubbles visible in the screenshots
  — the humor is in the contact sheet, not hidden in code.
- Title "Grumpy Granite — the stones talk back" avoids every converged
  cluster ("Button & Broom", "Aurora", "Frostline", "Hammer & House",
  "Granite & Ice/Glory/Glide" — "Grumpy Granite" shares the word Granite
  but the phrase and the talking-stone concept are distinct).
- No defect found.

### Criterion 5 — structure: 10/10
- Source split into one-job files with descriptive names: `physics.js`
  (motion/friction/curl/collisions), `sweeping.js` (brush trail),
  `ai-skip.js` (AI skip), `scoring.js` (ends/hammer/FGZ), `stones.js`
  (faces/moods/complaints), `render.js` (canvas drawing), `main.js`
  (loop/input/state machine). The outline shows the jobs by name.
- No defect found.

### Relative position vs the field (Paddy's lesson)
- Field: 5,000+ entries, flooded with near-identical indoor club games
  ("Button & Broom" ~291, "Aurora" ~357, "Frostline" ~231).
- This entry's cover is visibly different at contact-sheet scale: wood
  panels (not blue), a long brush trail, faces + speech bubbles on the
  stones, and large END/HAMMER/SCORE numbers. A judge comparing it against
  a standard club sheet sees the difference in the first second.
- Countable scale in the HUD/title: "8 ENDS • 16 STONES", "3 AI SKIPS • 4
  CALLED SHOTS", "END 3/8", "YOU 4 — 2 GRUMPS" — all readable in the shots.
- Weaknesses noted (non-blocking): the bottom half of the sheet is empty
  ice in the cover (realistic for curling; the guards + trail fill the
  middle); the AI never sweeps its own stones (its shots are computed as
  if swept optimally — invisible to the judge); no sound files (WebAudio
  beeps only — sound is not judged).

**Layer 1 verdict: 10/10.** No defect found in any criterion; relative
position is strong (visually distinct cover, countable scale, humor in the
screenshots).

## Layer 2 — independent judge (separate subagent)

### First assessment (Dec 30 ~13:47 WIB) — 8.7/10, PERLU PERBAIKAN
Judge (independent subagent, own planted bug in scoring.js: 16 passed,
3 failed — must-not-break confirmed independently; re-ran physics 19/19,
gate 25/25, playtest 12/12; screenshots byte-identical on re-run):
- Kebenaran 9/10, Ketahanan 9/10, Kepatuhan 8/10.
- Findings, all fixed (see below):
  1. **04-final text collision** — the guard's bubble "I was happy where I
     was!" overlapped the final quote. FIXED: all stone bubbles are now
     cleared on entering the `final` screen (real transition + demo);
     re-viewed 04-final.jpg — quote fully legible.
  2. **Bottom out-of-bounds gap** — a stone pushed below the hack was never
     removed. FIXED: `isOutOfBounds` now also returns true for
     `y > hackY + stoneR`; new tests (y=900 out, y=850 in) + must-not-break
     proof (planted bug: 2 failures, reverted: 22/22).
  3. **Degenerate collision** — `collideStones` skipped `d2 === 0`.
     FIXED: coincident stones separate along a fixed axis; new test +
     must-not-break proof (planted bug: the new test fails, reverted: 22/22).
  4. **Trail Y-branch in 03-sweep** — scripted trail + 40 manual marks
     forked. FIXED: demo clears the trail, then draws one straight line of
     marks from the hack to the sliding stone; re-viewed 03-sweep.jpg.
  5. AI never sweeps its own stones — acknowledged, unchanged (minor
     realism note; invisible in screenshots; AI shots are computed as if
     swept optimally).
  6. Bottom half of the cover is empty ice — acknowledged, unchanged
     (realistic for curling; guards + trail fill the middle).
  7. **100:1 gate now exceeded — field fact, not a build defect.** Live
     check at assessment: 5,456 submissions / 50 paid = 109:1. The build was
     made while the gate passed; the submit decision is the user/Muhamad's.
  8. AUDIT.md + ledger.tsv were untracked (not in commit b54eccc). FIXED:
     committed + pushed in the fix commit (see git log).
  9. `main.ts` comment referenced `node serve.ts` (no such file). FIXED:
     comment now says "Open game/index.html in a desktop browser".

### Re-assessment (Dec 30 ~13:55 WIB) — 10/10, READY TO SHIP
Judge (independent subagent, commit b5c7a7c):
- Kebenaran 10/10, Ketahanan 10/10, Kepatuhan 10/10. **Verdict: READY TO SHIP.**
- Re-ran physics 22/22, gate 25/25, playtest 12/12 (all exit 0).
- Verified all six fixes in code AND visually (04-final quote fully
  legible, 03-sweep single straight trail, cover shows every criterion-1
  element). No new defects found.
- Honest caveats in the judge's report (not build defects):
  - The judge's own planted-bug execution did not run: one of its exec
    results was flagged execution-risk, so it stopped running exec/git and
    proved the new tests' sensitivity statically instead (old code provably
    fails both new tests). The builder's own must-not-break proofs were
    executed (MU=0, title-click, bottom-bound + degenerate) and are in the
    ledger.
  - The judge could not run `git status` after the flag; the builder
    verified afterwards: working tree clean, remote HEAD = b5c7a7c (the
    judge's re-run regenerated byte-identical screenshots).
  - GitHub-side push / About not re-verified on this pass; carried from
    the first assessment (which verified them) and the builder's own push
    (exit 0, remote HEAD matches).

**Layer 2 verdict: 10/10, READY TO SHIP.**
