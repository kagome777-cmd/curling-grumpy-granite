// physics.js — stone motion, friction, curl, collisions, hog line.
// Pure ES module, no DOM: the unit tests import it in Node.
export const SHEET = {
  left: 360, right: 920,          // sheet edges (x)
  backY: 110,                     // back line (top)
  teeY: 200,                      // tee line / button height
  hogY: 600,                      // far hog line
  hackY: 840,                     // hack (delivery point)
  cx: 640,                        // sheet centre x
  houseR: 144,                    // 12-foot ring radius
  ring8: 96, ring4: 48, buttonR: 10,
  stoneR: 15,
};
// Friction deceleration (px/s^2) on plain ice; sweeping multiplies it.
export const MU = 26;
export const SWEEP_MU = 0.55;    // sweeping cuts friction to 55%
export const CURL_A = 5.5;        // lateral curl acceleration (px/s^2)
export const SWEEP_CURL = 0.30;   // sweeping cuts curl to 30%
export const RESTITUTION = 0.92;  // stone-stone bounce
export const STOP_SPEED = 6;      // below this a stone is at rest

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0,
    rot: 0,            // -1 curls left, +1 curls right
    moving: false, delivered: false,
    mood: 'grumpy',    // grumpy | worried | angry | smug | dizzy
    bubble: null,      // { text, until } in game time ms
    swept: 0,          // frames spent sweeping (for the trail)
  };
}

// Velocity needed to travel `dist` px and stop at the target (draw weight).
export function drawSpeed(dist) { return Math.sqrt(2 * MU * Math.max(0, dist)); }

// One integration step for a sliding stone. `sweeping` is true while the
// player (or AI) is sweeping this stone. Returns true while still moving.
export function stepStone(s, dt, sweeping) {
  const speed = Math.hypot(s.vx, s.vy);
  if (speed <= 0) { s.moving = false; return false; }
  const mu = MU * (sweeping ? SWEEP_MU : 1);
  const curl = CURL_A * (sweeping ? SWEEP_CURL : 1);
  // Friction opposes motion.
  const nx = s.vx / speed, ny = s.vy / speed;
  let nvx = s.vx - nx * mu * dt;
  let nvy = s.vy - ny * mu * dt;
  // Curl bends the path sideways (perpendicular to travel, by rotation).
  const px = -ny * s.rot, py = nx * s.rot;
  nvx += px * curl * dt;
  nvy += py * curl * dt;
  // Stop if friction would reverse the stone.
  const nspeed = Math.hypot(nvx, nvy);
  if (nspeed < STOP_SPEED || (nvx * s.vx + nvy * s.vy) < 0) {
    s.vx = 0; s.vy = 0; s.moving = false; return false;
  }
  s.vx = nvx; s.vy = nvy;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.moving = true;
  return true;
}

// Resolve elastic collisions between equal-mass stones.
// Returns a list of hits { a, b, speed } for sound/bubbles.
export function collideStones(stones) {
  const hits = [];
  const r = SHEET.stoneR * 2;
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      // Degenerate case: two stones at exactly the same spot. Separate
      // them along a fixed axis instead of skipping (and dividing by zero).
      let nx, ny, d;
      if (d2 < 1e-9) { nx = 1; ny = 0; d = 0; }
      else { d = Math.sqrt(d2); nx = dx / d; ny = dy / d; }
      // Separate overlap.
      const overlap = (r - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      // Exchange the normal velocity components (equal mass, restitution).
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn >= 0) continue; // moving apart
      const impulse = -(1 + RESTITUTION) * vn / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = Math.hypot(a.vx, a.vy) > STOP_SPEED;
      b.moving = Math.hypot(b.vx, b.vy) > STOP_SPEED;
      hits.push({ a, b, speed: -vn });
    }
  }
  return hits;
}

export function distToButton(s) {
  return Math.hypot(s.x - SHEET.cx, s.y - SHEET.teeY);
}

export function inHouse(s) { return distToButton(s) <= SHEET.houseR; }

// Guard zone: between the far hog line and the tee line, outside the house.
export function inGuardZone(s) {
  return s.y > SHEET.teeY && s.y < SHEET.hogY && !inHouse(s);
}

export function isOutOfBounds(s) {
  return s.x < SHEET.left + SHEET.stoneR || s.x > SHEET.right - SHEET.stoneR ||
    s.y < SHEET.backY + SHEET.stoneR || s.y > SHEET.hackY + SHEET.stoneR;
}

// A delivered stone that stops before the far hog line is hogged.
export function isHogged(s) { return s.y > SHEET.hogY; }
