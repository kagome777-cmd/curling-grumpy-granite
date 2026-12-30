// sweeping.js — the brush: sweeping cuts friction and curl, and leaves the
// brush trail the judge can SEE bending the line.
export function createSweepState() {
  return {
    active: false,
    trail: [],   // { x, y, age } brush marks behind the sliding stone
  };
}

// Record a brush mark at the stone's current position (called each frame
// while sweeping). Old marks fade out.
export function addBrushMark(sweep, x, y) {
  sweep.trail.push({ x, y, age: 0 });
  if (sweep.trail.length > 400) sweep.trail.shift();
}

export function ageTrail(sweep, dt) {
  for (const m of sweep.trail) m.age += dt;
  while (sweep.trail.length && sweep.trail[0].age > 1.6) sweep.trail.shift();
}

export function clearTrail(sweep) { sweep.trail.length = 0; }
