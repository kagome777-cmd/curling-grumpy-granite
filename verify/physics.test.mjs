// physics.test.mjs — unit tests for physics.js + scoring.js (Node, no DOM).
// Run: node verify/physics.test.mjs  (exit 0 = all pass)
import { SHEET, MU, drawSpeed, stepStone, collideStones, createStone, inHouse, isHogged, isOutOfBounds, mulberry32 } from '../game/js/physics.js';
import { scoreEnd, guardZoneCheck, nextHammer } from '../game/js/scoring.js';

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} — ${detail}`); }
}
function approx(a, b, tol) { return Math.abs(a - b) <= tol; }

// 1. A draw thrown at drawSpeed(dist) stops within 12 px of the target.
{
  const s = createStone('you', SHEET.cx, SHEET.hackY);
  const dist = SHEET.hackY - SHEET.teeY; // 640
  s.vy = -drawSpeed(dist); s.vx = 0; s.rot = 0; s.moving = true;
  let steps = 0;
  while (s.moving && steps < 60 * 20) { stepStone(s, 1 / 60, false); steps++; }
  check('draw stops at the button', approx(s.y, SHEET.teeY, 12) && Math.abs(s.x - SHEET.cx) < 2, `stopped at y=${s.y.toFixed(1)}`);
}

// 2. Friction always stops a sliding stone.
{
  const s = createStone('you', SHEET.cx, 500);
  s.vy = -150; s.moving = true;
  let steps = 0;
  while (s.moving && steps < 60 * 30) { stepStone(s, 1 / 60, false); steps++; }
  check('friction stops the stone', !s.moving && s.vx === 0 && s.vy === 0, `steps=${steps}`);
}

// 3. Curl bends the line: rot=+1 drifts right, rot=-1 drifts left, rot=0 straight.
{
  const run = (rot) => {
    const s = createStone('you', SHEET.cx, SHEET.hackY);
    s.vy = -drawSpeed(640); s.rot = rot; s.moving = true;
    let steps = 0;
    while (s.moving && steps < 60 * 20) { stepStone(s, 1 / 60, false); steps++; }
    return s.x;
  };
  const xr = run(1), xl = run(-1), x0 = run(0);
  check('curl bends right with rot=+1', xr > SHEET.cx + 20, `x=${xr.toFixed(1)}`);
  check('curl bends left with rot=-1', xl < SHEET.cx - 20, `x=${xl.toFixed(1)}`);
  check('no curl with rot=0', Math.abs(x0 - SHEET.cx) < 2, `x=${x0.toFixed(1)}`);
}

// 4. Sweeping carries a stone farther than the same throw unswept.
{
  const run = (sweep) => {
    const s = createStone('you', SHEET.cx, SHEET.hackY);
    s.vy = -drawSpeed(640); s.rot = 0; s.moving = true;
    let steps = 0;
    while (s.moving && steps < 60 * 20) { stepStone(s, 1 / 60, sweep); steps++; }
    return s.y;
  };
  const ySwept = run(true), yPlain = run(false);
  check('sweeping extends the slide', ySwept < yPlain - 30, `swept y=${ySwept.toFixed(1)} plain y=${yPlain.toFixed(1)}`);
}

// 5. Head-on collision transfers the momentum (shooter stops, target moves).
{
  const a = createStone('you', 640, 400); a.vy = -120; a.moving = true;
  const b = createStone('ai', 640, 380); b.moving = false;
  let steps = 0;
  while (steps < 60 && Math.hypot(a.vx, a.vy) > 0) { stepStone(a, 1 / 60, false); collideStones([a, b]); steps++; if (Math.hypot(b.vx, b.vy) > 50) break; }
  check('collision transfers momentum', Math.hypot(b.vx, b.vy) > 50 && Math.hypot(a.vx, a.vy) < 60, `a=${Math.hypot(a.vx, a.vy).toFixed(1)} b=${Math.hypot(b.vx, b.vy).toFixed(1)}`);
}

// 6. Scoring: closest stone wins; count all of one team closer than the
//    opponent's closest; empty house scores nothing.
{
  const mk = (team, x, y) => createStone(team, x, y);
  const r1 = scoreEnd([mk('you', 640, 200), mk('ai', 640, 260)]);
  check('scoring: 1 point for the closest stone', r1.winner === 'you' && r1.points === 1, JSON.stringify(r1));
  const r2 = scoreEnd([mk('you', 640, 200), mk('you', 660, 220), mk('ai', 640, 260)]);
  check('scoring: 2 points for two closer stones', r2.winner === 'you' && r2.points === 2, JSON.stringify(r2));
  const r3 = scoreEnd([mk('you', 640, 500), mk('ai', 640, 520)]);
  check('scoring: empty house scores nothing', r3.winner === null && r3.points === 0, JSON.stringify(r3));
  const r4 = scoreEnd([mk('ai', 640, 200), mk('you', 640, 210), mk('you', 640, 230)]);
  check('scoring: opponent closest wins 1', r4.winner === 'ai' && r4.points === 1, JSON.stringify(r4));
}

// 7. Free-guard zone: a guard moved during the first 4 stones is restored
//    and the shooter is removed; after stone 4 there is no restore.
{
  const guard = createStone('you', 570, 500); // in the guard zone
  const shooter = createStone('ai', 640, 500);
  const pre = [{ stone: guard, x: 570, y: 500 }];
  guard.x = 600; guard.y = 480; // it was hit and moved
  const r = guardZoneCheck(pre, shooter, 3);
  check('FGZ: guard restored, shooter removed (stones 1-4)', r.violated && guard.x === 570 && guard.y === 500 && shooter.removed, JSON.stringify({ violated: r.violated, gx: guard.x, gy: guard.y, removed: shooter.removed }));
  const guard2 = createStone('you', 570, 500);
  const shooter2 = createStone('ai', 640, 500);
  const pre2 = [{ stone: guard2, x: 570, y: 500 }];
  guard2.x = 600; guard2.y = 480;
  const r2 = guardZoneCheck(pre2, shooter2, 6);
  check('FGZ: no restore after stone 4', !r2.violated && guard2.x === 600 && !shooter2.removed, JSON.stringify({ violated: r2.violated }));
}

// 8. Hog line + out of bounds.
{
  const s = createStone('you', 640, 700);
  check('hogged: stone stopped before the hog line', isHogged(s) === true, `y=${s.y}`);
  const s2 = createStone('you', 640, 300);
  check('not hogged past the hog line', isHogged(s2) === false, `y=${s2.y}`);
  const s3 = createStone('you', 300, 300);
  check('out of bounds past the side line', isOutOfBounds(s3) === true, `x=${s3.x}`);
  const s4 = createStone('you', 640, 900);
  check('out of bounds below the hack', isOutOfBounds(s4) === true, `y=${s4.y}`);
  const s5 = createStone('you', 640, 850);
  check('not out of bounds just below the hack', isOutOfBounds(s5) === false, `y=${s5.y}`);
}

// 8b. Degenerate collision: two stones at exactly the same spot separate.
{
  const a = createStone('you', 640, 400);
  const b = createStone('ai', 640, 400);
  collideStones([a, b]);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  check('degenerate collision separates coincident stones', d >= SHEET.stoneR * 2 - 0.01, `d=${d.toFixed(2)}`);
}

// 9. Hammer: the team that did not score gets it; a blank end keeps it.
{
  check('hammer goes to the non-scoring team', nextHammer('you', 'you') === 'ai' && nextHammer('ai', 'ai') === 'you');
  check('blank end keeps the hammer', nextHammer(null, 'ai') === 'ai');
}

// 10. Determinism: the same seeded scripted throws give the same board.
{
  const runSim = () => {
    const rng = mulberry32(77);
    const stones = [];
    const throws = [
      { tx: 570, ty: 510, w: 0.78, rot: 1, team: 'you' },
      { tx: 710, ty: 510, w: 0.78, rot: -1, team: 'ai' },
      { tx: 630, ty: 230, w: 1.0, rot: 1, team: 'you' },
    ];
    for (const th of throws) {
      const s = createStone(th.team, SHEET.cx, SHEET.hackY);
      const dx = th.tx - SHEET.cx, dy = th.ty - SHEET.hackY;
      const len = Math.hypot(dx, dy) || 1;
      const sp = drawSpeed(len) * th.w;
      s.vx = (dx / len) * sp; s.vy = (dy / len) * sp; s.rot = th.rot; s.moving = true;
      stones.push(s);
      let steps = 0;
      while (s.moving && steps < 60 * 40) { stepStone(s, 1 / 60, false); collideStones(stones); steps++; }
    }
    return stones.map((s) => `${s.x.toFixed(3)},${s.y.toFixed(3)}`).join('|');
  };
  check('deterministic simulation', runSim() === runSim(), runSim().slice(0, 80));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
